import type { PostgrestError } from '@supabase/supabase-js';

import { fetchRealDivisionOverrides } from '@/services/divisions/RealDivisionService';
import { SeasonBreakdown, TeamAdvancedStats } from '@/types/teamAdvancedStats';
import { isPlayedPlayoffMatch } from '@/utils/career/isPlayedPlayoffMatch';
import { findTiedPlaces } from '@/utils/career/playoffPlace';
import { applyRealDivisions } from '@/utils/divisions/realDivisionOverrides';
import { handleDatabaseError } from '@/utils/errorHandler';
import { findTeamSeasonBracketHref } from '@/utils/history/bracketLinks';
import { DEFAULT_DIVISION_WEIGHT } from '@/utils/rankingUtils/defaultDivisionWeight';

import { buildSeasonBreakdown } from './assemblers';
import { calculateBestWorstDivisionTiers, calculatePowerScoreTrend } from './calculations';
import { buildBracketInfoMap, buildTeamDivisionMap, groupMatchesBySeason } from './mappers';
import { fetchBracketsByIds, fetchSeasonBreakdownQueries } from './queries';
import type { SeasonStatRow } from './types';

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
      allTeamSeasonStatsResult,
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

  if (allTeamSeasonStatsResult.error) {
    handleDatabaseError(
      allTeamSeasonStatsResult.error as PostgrestError,
      'Failed to fetch all team season stats for division lookup'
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

  const allMatches = [
    ...(Array.isArray(currentMatches) ? currentMatches : []),
    ...(Array.isArray(archivedMatches) ? archivedMatches : []),
  ];

  if (!seasonStats || seasonStats.length === 0) {
    return null;
  }

  // A team moved to Hidden after it dropped out is filed under its real division.
  const teamDivisionMap = applyRealDivisions(
    buildTeamDivisionMap(allTeamSeasonStatsResult.data),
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
      (allTeamSeasonStatsResult.data ?? []).filter(
        (row) => row.season_id === stat.season_id && row.division_name === stat.division_name
      )
    ).has(stat.playoff_rank);

  const seasons: SeasonBreakdown[] = seasonStats.map((stat) =>
    buildSeasonBreakdown(stat, teamId, matchesBySeason, playoffMatchesBySeason, teamDivisionMap, {
      isTiedPlace: isTied(stat),
      bracketHref: findTeamSeasonBracketHref(teamBrackets, stat.season_id),
    })
  );

  const seasonsWithPowerScore = seasons.filter((season) => season.powerScore !== null);
  const averagePowerScore =
    seasonsWithPowerScore.length > 0
      ? seasonsWithPowerScore.reduce((sum, season) => sum + (season.powerScore || 0), 0) /
        seasonsWithPowerScore.length
      : 0;

  const bestSeason =
    seasonsWithPowerScore.length > 0
      ? seasonsWithPowerScore.reduce((best, season) =>
          (season.powerScore || 0) > (best.powerScore || 0) ? season : best
        )
      : null;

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
    bestDivisionTier,
    worstDivisionTier,
  };
};
