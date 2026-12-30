import type { PostgrestError } from '@supabase/supabase-js';

import { fetchRealDivisionOverrides } from '@/services/divisions/RealDivisionService';
import { SeasonBreakdown, TeamAdvancedStats } from '@/types/teamAdvancedStats';
import { isPlayedPlayoffMatch } from '@/utils/career/isPlayedPlayoffMatch';
import { findTiedPlaces } from '@/utils/career/playoffPlace';
import { applyRealDivisions } from '@/utils/divisions/realDivisionOverrides';
import { handleDatabaseError } from '@/utils/errorHandler';
import { findTeamSeasonBracketHref } from '@/utils/history/bracketLinks';
import { decideFrom, scoreRange } from '@/utils/history/verifiedTotals';
import { DEFAULT_DIVISION_WEIGHT } from '@/utils/rankingUtils/defaultDivisionWeight';

import { buildSeasonBreakdown } from './assemblers';
import {
  calculateBestWorstDivisionTiers,
  calculatePowerScoreTrend,
  getPowerScoreTrendCounts,
} from './calculations';
import { buildBracketInfoMap, buildTeamDivisionMap, groupMatchesBySeason } from './mappers';
import {
  fetchBracketsByIds,
  fetchSeasonBreakdownQueries,
  type FetchSeasonBreakdownQueryResults,
} from './queries';
import type { SeasonStatRow } from './types';

type Rows<K extends 'archivedMatchesResult' | 'playoffMatchesResult'> = NonNullable<
  FetchSeasonBreakdownQueryResults[K]['data']
>;

/**
 * Checks a stored season row against the team's own results, with the same decision as
 * the season card, History and Insights. A row that they deny gets the record they give,
 * and loses its Power Score: that one cannot be worked out here.
 */
const checkStats = (
  teamId: string,
  matches: Rows<'archivedMatchesResult'>,
  playoffs: Rows<'playoffMatchesResult'>,
  brackets: readonly { id: string; season_id: string | null }[]
) => {
  const gamesOf = (one: number | null, two: number | null) =>
    one === null || two === null ? null : ([one, two] as const);
  const decide = decideFrom({
    brackets: brackets.map((row) => ({ id: row.id, seasonId: row.season_id, format: null })),
    regularMatches: matches.map((row) => ({
      id: row.id,
      seasonId: row.season_id,
      date: null,
      team1Id: row.team1_id,
      team2Id: row.team2_id,
      winnerId: row.winner_id,
      isLevel: Boolean(row.team1_game_wins) && row.team1_game_wins === row.team2_game_wins,
      games: gamesOf(row.team1_game_wins, row.team2_game_wins),
    })),
    playoffMatches: playoffs.map((row) => ({
      id: row.id,
      bracketId: row.bracket_id,
      round: null,
      position: null,
      matchType: null,
      team1Id: row.team1_id,
      team2Id: row.team2_id,
      winnerId: row.winner_id,
      games: gamesOf(row.team1_score, row.team2_score),
    })),
  });
  return (stat: SeasonStatRow) => {
    const isOpen = stat.seasons?.is_active === true || stat.seasons?.playoffs_active === true;
    const stored = {
      teamId,
      seasonId: stat.season_id,
      powerScore: stat.power_score,
      matchWins: stat.match_wins ?? 0,
      matchLosses: stat.match_losses ?? 0,
      gameWins: stat.game_wins ?? 0,
      gameLosses: stat.game_losses ?? 0,
    };
    const totals = decide(stored);
    if (isOpen || !totals.isStale) return { stat, correction: null, highestScore: null };
    const { record, games } = totals;
    return {
      stat: {
        ...stat,
        power_score: null,
        ...(record && { match_wins: record.wins, match_losses: record.losses }),
        ...(games && { game_wins: games.wins, game_losses: games.losses }),
      },
      correction: { hasRecord: record !== null, hasGames: games !== null },
      /** The most the Power Score can be now, on the 0-100 scale. */
      highestScore: scoreRange(stored, { ...totals, offsets: totals.gamesMoved }).high * 100,
    };
  };
};

/**
 * Fetch season-by-season breakdown stats for a team.
 * Returns null if no data exists.
 *
 * Database query failures throw so callers can handle data access errors consistently.
 * Returns null only when the primary season stats query succeeds with no rows.
 */
export const fetchSeasonBreakdown = async (teamId: string): Promise<TeamAdvancedStats | null> => {
  // The real-division lookup never throws, so it runs beside the queries.
  const [
    {
      seasonStatsResult,
      allTeamSeasonStats,
      currentMatchesResult,
      archivedMatchesResult,
      playoffMatchesResult,
    },
    realDivisions,
  ] = await Promise.all([fetchSeasonBreakdownQueries(teamId), fetchRealDivisionOverrides()]);

  if (seasonStatsResult.error) {
    handleDatabaseError(
      seasonStatsResult.error as PostgrestError,
      'Failed to fetch team season stats'
    );
  }

  if (currentMatchesResult.error) {
    handleDatabaseError(
      currentMatchesResult.error as PostgrestError,
      'Failed to fetch current matches for season breakdown'
    );
  }
  if (archivedMatchesResult.error) {
    handleDatabaseError(
      archivedMatchesResult.error as PostgrestError,
      'Failed to fetch archived matches for season breakdown'
    );
  }
  if (playoffMatchesResult.error) {
    handleDatabaseError(
      playoffMatchesResult.error as PostgrestError,
      'Failed to fetch playoff matches for season breakdown'
    );
  }

  const seasonStats = seasonStatsResult.data;
  const currentMatches = currentMatchesResult.data;
  const archivedMatches = archivedMatchesResult.data;
  // A bye is not a playoff win: only matches with two teams count.
  const playoffMatchesRaw = (playoffMatchesResult.data ?? []).filter(isPlayedPlayoffMatch);

  // A match can be in both tables: its current row counts, and only once.
  const allMatches = [
    ...new Map(
      [...(archivedMatches ?? []), ...(currentMatches ?? [])].map((row) => [row.id, row])
    ).values(),
  ];

  if (!seasonStats || seasonStats.length === 0) {
    return null;
  }

  // A team moved to Hidden after it dropped out is filed under its real division.
  const teamDivisionMap = applyRealDivisions(
    buildTeamDivisionMap(allTeamSeasonStats),
    realDivisions
  );

  const bracketIds = [
    ...new Set(playoffMatchesRaw.map((match) => match.bracket_id).filter(Boolean)),
  ] as string[];

  const { data: brackets, error: bracketsError } =
    bracketIds.length > 0 ? await fetchBracketsByIds(bracketIds) : { data: [], error: null };
  if (bracketsError) {
    handleDatabaseError(bracketsError, 'Failed to fetch bracket info for season breakdown');
  }

  const bracketInfoMap = buildBracketInfoMap(
    (brackets ?? []).map((b) => ({
      id: b.id,
      season_id: b.season_id,
      divisions: b.divisions
        ? { division_weight: b.divisions.division_weight ?? DEFAULT_DIVISION_WEIGHT }
        : null,
    }))
  );

  const playoffMatches = playoffMatchesRaw.map((match) => ({
    ...match,
    bracketInfo: match.bracket_id ? bracketInfoMap[match.bracket_id] : null,
  }));

  const { matchesBySeason, playoffMatchesBySeason } = groupMatchesBySeason(
    allMatches,
    playoffMatches
  );

  // The brackets this team played in, for the link beside its place.
  const teamBrackets = (brackets ?? []).flatMap((bracket) =>
    bracket.season_id
      ? [
          {
            bracketId: bracket.id,
            seasonId: bracket.season_id,
            // Strictly false, as on the Playoffs page: a row with no flag is drawn.
            drawable: bracket.uses_brackets_manager !== false,
          },
        ]
      : []
  );
  /** True when another team of the same division and season has the same place. */
  const isTied = (stat: SeasonStatRow): boolean =>
    stat.playoff_rank !== null &&
    findTiedPlaces(
      allTeamSeasonStats.filter(
        (row) => row.season_id === stat.season_id && row.division_name === stat.division_name
      )
    ).has(stat.playoff_rank);

  const checked = seasonStats.map(
    checkStats(teamId, allMatches, playoffMatchesRaw, brackets ?? [])
  );
  const seasons: SeasonBreakdown[] = checked.map(({ stat, correction }) =>
    buildSeasonBreakdown(stat, teamId, matchesBySeason, playoffMatchesBySeason, teamDivisionMap, {
      isTiedPlace: isTied(stat),
      bracketHref: findTeamSeasonBracketHref(teamBrackets, stat.season_id),
      correction,
    })
  );

  const seasonsWithPowerScore = seasons.filter((season) => season.powerScore !== null);
  const averagePowerScore =
    seasonsWithPowerScore.length > 0
      ? seasonsWithPowerScore.reduce((sum, season) => sum + (season.powerScore || 0), 0) /
        seasonsWithPowerScore.length
      : null;

  const highestKnown =
    seasonsWithPowerScore.length > 0
      ? seasonsWithPowerScore.reduce((best, season) =>
          (season.powerScore || 0) > (best.powerScore || 0) ? season : best
        )
      : null;
  // No best season while one with an old score could be it.
  const isInReview = checked.some(
    ({ highestScore }) => highestScore !== null && highestScore >= (highestKnown?.powerScore ?? 0)
  );
  const bestSeason = isInReview ? null : highestKnown;

  const worstSeason =
    seasonsWithPowerScore.length > 0
      ? seasonsWithPowerScore.reduce((worst, season) =>
          (season.powerScore || 0) < (worst.powerScore || 0) ? season : worst
        )
      : null;

  const powerScoreTrend = calculatePowerScoreTrend(seasonsWithPowerScore);
  const { bestDivisionTier, worstDivisionTier } = calculateBestWorstDivisionTiers(seasons);

  return {
    seasons,
    bestSeason,
    worstSeason,
    averagePowerScore,
    powerScoreTrend,
    powerScoreTrendCounts: getPowerScoreTrendCounts(seasonsWithPowerScore.length),
    bestDivisionTier,
    worstDivisionTier,
  };
};
