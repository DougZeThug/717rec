import { BRACKET_FORMATS } from '@/constants/brackets';
import { supabase } from '@/integrations/supabase/client';
import type { RecapFactsV1 } from '@/types/recapEdition';
import type { CardEdition, CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { handleDatabaseError } from '@/utils/errorHandler';
import { newestSeasonFirst } from '@/utils/teamDetailsUtils/lastSeason';
import { assertValidUuid } from '@/utils/validation';

/** The team's newest finished season, whichever that is on the day of the visit. */
export const LAST_SEASON = 'last';

interface Sides {
  id: string;
  team1_id: string | null;
  team2_id: string | null;
  winner_id: string | null;
}

/** A result from the team's side. A bye has no opponent and is no match. */
const toCardMatch = (
  teamId: string,
  row: Sides,
  games: [number | null, number | null],
  rest: Pick<CardMatch, 'seasonId' | 'date' | 'playoff'>
): CardMatch => {
  const isTeam1 = row.team1_id === teamId;
  const [us, them] = isTeam1 ? games : [games[1], games[0]];
  const lost = row.winner_id === null ? 'T' : 'L';
  return {
    id: row.id,
    opponentId: isTeam1 ? row.team2_id : row.team1_id,
    result: row.winner_id === teamId ? 'W' : lost,
    games: us === null || them === null || us + them === 0 ? null : [us, them],
    ...rest,
  };
};

/**
 * The published recaps of one season, newest week first, with the approved line
 * about the team and the names as printed. A draft or an unpublished recap is
 * never read: the card must not quote what the league took back.
 */
const fetchEditions = async (seasonId: string, teamId: string): Promise<CardEdition[]> => {
  const { data: editions, error } = await supabase
    .from('recap_editions')
    .select('season_slug, week_number, published_version_id')
    .eq('season_id', seasonId)
    .eq('status', 'published')
    .order('week_number', { ascending: false });
  if (error) handleDatabaseError(error, 'Failed to fetch the published recaps of the season');

  const versionIds = (editions ?? []).flatMap((row) => row.published_version_id ?? []);
  if (versionIds.length === 0) return [];
  const { data: versions, error: versionError } = await supabase
    .from('recap_edition_versions')
    .select('id, facts, blurbs')
    .in('id', versionIds);
  if (versionError) handleDatabaseError(versionError, 'Failed to fetch the recap contents');

  const byId = new Map((versions ?? []).map((version) => [version.id, version]));
  return (editions ?? []).flatMap((row): CardEdition[] => {
    const version = byId.get(row.published_version_id ?? '');
    if (!version) return [];
    const facts = version.facts as unknown as RecapFactsV1;
    const lines = (version.blurbs ?? {}) as Record<string, string | undefined>;
    const printed = [
      ...facts.divisions.flatMap((division) => division.standings),
      ...(facts.powerRankings ?? []),
    ];
    return [
      {
        seasonSlug: row.season_slug,
        weekNumber: row.week_number,
        weekStartIso: facts.weekStartIso,
        weekEndIso: facts.weekEndIso,
        line: lines[teamId]?.trim() || null,
        names: Object.fromEntries(printed.map((team) => [team.teamId, team.teamName])),
      },
    ];
  });
};

/**
 * Everything one team's season card is worked out from: the team's stored
 * seasons, its completed matches (a season can sit in both match tables while it
 * is being archived), the season's champions and its published recaps. Public
 * rows only: no player, no note and no match without a result.
 *
 * @param season a season id, or LAST_SEASON for the newest finished one
 * @throws {DatabaseError} When a read fails: half a season would print a wrong record
 */
export const fetchSeasonCardSource = async (
  teamId: string,
  season: string
): Promise<SeasonCardSource> => {
  assertValidUuid(teamId, 'teamId');
  const isTeam = `team1_id.eq.${teamId},team2_id.eq.${teamId}`;
  const matchColumns =
    'id, season_id, date, team1_id, team2_id, winner_id, team1_game_wins, team2_game_wins';

  const [stats, current, archived, playoffs] = await Promise.all([
    supabase
      .from('team_season_stats')
      .select(
        'season_id, match_wins, match_losses, champion, runner_up, playoff_rank, division_name, seasons!inner(name, start_date, is_active, playoffs_active)'
      )
      .eq('team_id', teamId),
    supabase.from('matches').select(matchColumns).or(isTeam).eq('iscompleted', true),
    supabase.from('matches_archive').select(matchColumns).or(isTeam).eq('iscompleted', true),
    supabase
      .from('playoff_matches')
      // Two foreign keys join playoff_matches to brackets, so the embed names one.
      .select(
        'id, round, match_type, team1_id, team2_id, winner_id, team1_score, team2_score, brackets!playoff_matches_bracket_id_fkey(season_id, format)'
      )
      .or(isTeam)
      .not('winner_id', 'is', null),
  ]);
  for (const { error } of [stats, current, archived, playoffs]) {
    if (error) handleDatabaseError(error, 'Failed to fetch the season card');
  }

  const rows = (stats.data ?? [])
    .map((row) => ({
      ...row,
      seasonId: row.season_id,
      seasonStartDate: row.seasons.start_date,
    }))
    .sort(newestSeasonFirst);
  const seasons = rows.map((row): CardSeason => ({
    id: row.season_id,
    name: row.seasons.name,
    startDate: row.seasons.start_date,
    isOver: row.seasons.is_active !== true && row.seasons.playoffs_active !== true,
    divisionName: isHiddenDivisionName(row.division_name) ? null : row.division_name,
    matchWins: row.match_wins,
    matchLosses: row.match_losses,
    playoffRank: row.playoff_rank,
    isChampion: row.champion === true,
    isRunnerUp: row.runner_up === true,
  }));

  // The same row can be in both tables for a moment, so matches go by id.
  const regular = new Map(
    [...(archived.data ?? []), ...(current.data ?? [])].map((row) => [
      row.id,
      toCardMatch(teamId, row, [row.team1_game_wins, row.team2_game_wins], {
        seasonId: row.season_id,
        date: row.date,
        playoff: null,
      }),
    ])
  );
  const inPlayoffs = (playoffs.data ?? []).map((row) =>
    toCardMatch(teamId, row, [row.team1_score, row.team2_score], {
      seasonId: row.brackets?.season_id ?? null,
      date: null,
      playoff: {
        group: row.match_type,
        round: row.round,
        // In single elimination that half of the bracket is the third-place match.
        isFinal: row.match_type === 'finals' && row.brackets?.format === BRACKET_FORMATS.DOUBLE,
      },
    })
  );

  const played = (picked: CardSeason) => picked.matchWins + picked.matchLosses > 0;
  const chosen =
    (season === LAST_SEASON
      ? seasons.find((entry) => entry.isOver && played(entry))
      : seasons.find((entry) => entry.id === season)) ?? null;
  const base = {
    seasons,
    season: chosen,
    // A bye has no opponent: nobody was beaten.
    matches: [...regular.values(), ...inPlayoffs.filter((match) => match.opponentId !== null)],
  };
  if (!chosen?.isOver) return { ...base, champions: {}, droppedOut: [], editions: [] };

  const [field, editions] = await Promise.all([
    supabase
      .from('team_season_stats')
      .select('team_id, champion, playoff_rank, division_name')
      .eq('season_id', chosen.id),
    fetchEditions(chosen.id, teamId),
  ]);
  if (field.error) handleDatabaseError(field.error, 'Failed to fetch the champions of the season');

  const teams = field.data ?? [];
  return {
    ...base,
    champions: Object.fromEntries(
      teams
        // A flag beside another stored place is not a confirmed title.
        .filter((row) => row.champion === true && (row.playoff_rank ?? 1) === 1)
        .map((row) => [row.team_id, row.division_name])
    ),
    droppedOut: teams
      .filter((row) => isHiddenDivisionName(row.division_name))
      .map((row) => row.team_id),
    editions,
  };
};
