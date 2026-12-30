import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages, SUPABASE_PAGE_SIZE } from '@/services/shared/pagination';
import { handleDatabaseError } from '@/utils/errorHandler';
import type {
  MatchGames,
  RecordBookSource,
  RecordPlayoffMatch,
  RecordRegularMatch,
  RecordSeasonStat,
} from '@/utils/history/recordBook';
import type { SeasonResults } from '@/utils/history/verifiedTotals';

interface MatchRow {
  id: string;
  season_id: string | null;
  date: string | null;
  team1_id: string | null;
  team2_id: string | null;
  winner_id: string | null;
  team1_game_wins: number | null;
  team2_game_wins: number | null;
}

// Only what the records need. Never metadata, players, published_by,
// created_by or any note: the Record Book is public.
const MATCH_COLUMNS =
  'id, season_id, date, team1_id, team2_id, winner_id, team1_game_wins, team2_game_wins';

const PLAYOFF_COLUMNS =
  'id, bracket_id, round, position, match_type, team1_id, team2_id, winner_id, team1_score, team2_score';

const isLevel = ({ team1_game_wins: one, team2_game_wins: two }: MatchRow): boolean =>
  one !== null && one > 0 && one === two;

const gamesOf = (one: number | null, two: number | null): MatchGames =>
  one === null || two === null ? null : [one, two];

const toRegularMatch = (row: MatchRow): RecordRegularMatch => ({
  id: row.id,
  seasonId: row.season_id,
  date: row.date,
  team1Id: row.team1_id,
  team2Id: row.team2_id,
  winnerId: row.winner_id,
  isLevel: isLevel(row),
  games: gamesOf(row.team1_game_wins, row.team2_game_wins),
});

interface PlayoffRow {
  id: string;
  bracket_id: string | null;
  round: number | null;
  position: number | null;
  match_type: string | null;
  team1_id: string | null;
  team2_id: string | null;
  winner_id: string | null;
  team1_score: number | null;
  team2_score: number | null;
}

const toPlayoffMatch = (row: PlayoffRow): RecordPlayoffMatch => ({
  id: row.id,
  bracketId: row.bracket_id,
  round: row.round,
  position: row.position,
  matchType: row.match_type,
  team1Id: row.team1_id,
  team2Id: row.team2_id,
  winnerId: row.winner_id,
  games: gamesOf(row.team1_score, row.team2_score),
});

/**
 * Both match tables as one list, each match once. While a season is archived a
 * match can be in both, and then the current row counts: it holds the last
 * correction, also one from a win to a tie. The same rule as toCardMatches in
 * src/services/seasonCard/cardRows.ts. Matches are told apart by id alone, so
 * two teams that met twice in one night keep both.
 */
const mergeMatches = (
  current: readonly MatchRow[],
  archived: readonly MatchRow[]
): RecordRegularMatch[] => {
  const byId = new Map([...archived, ...current].map((row) => [row.id, row]));
  return [...byId.values()].map(toRegularMatch);
};

/**
 * Everything the League Record Book and the offseason edition of the Insights
 * page are worked out from, in one parallel round of reads. The many-row tables are paged (PostgREST stops one
 * response at 1,000 rows; matches_archive alone holds more), each in a
 * unique order. Completed matches only; a tie (no winner) is kept so the
 * calculation can skip it on purpose. The career wins record is not read
 * here: it reuses the career rankings (useCareerRankings).
 *
 * @throws {DatabaseError} When any read fails: a partial book would show
 *   wrong records, not fewer.
 */
export const fetchRecordBookSource = async (): Promise<RecordBookSource> => {
  const [seasonsResult, teamsResult, bracketsResult, seasonStats, current, archived, playoffs] =
    await Promise.all([
      supabase.from('seasons').select('id, name, start_date, end_date, is_active, playoffs_active'),
      // Every team, Hidden included: a record holder may have dropped out since.
      supabase.from('teams').select('id, name, logo_url, image_url'),
      supabase.from('brackets').select('id, season_id, format'),
      fetchAllPages(
        (from, to) =>
          supabase
            .from('team_season_stats')
            .select(
              'team_id, season_id, champion, runner_up, playoff_rank, power_score, match_wins, match_losses, division_name, game_wins, game_losses'
            )
            .order('season_id', { ascending: true })
            .order('team_id', { ascending: true })
            .range(from, to),
        'Failed to fetch season results for the record book'
      ),
      fetchAllPages(
        (from, to) =>
          supabase
            .from('matches')
            .select(MATCH_COLUMNS)
            .eq('iscompleted', true)
            .order('id', { ascending: true })
            .range(from, to),
        'Failed to fetch matches for the record book'
      ),
      fetchAllPages(
        (from, to) =>
          supabase
            .from('matches_archive')
            .select(MATCH_COLUMNS)
            .eq('iscompleted', true)
            .order('id', { ascending: true })
            .range(from, to),
        'Failed to fetch archived matches for the record book',
        SUPABASE_PAGE_SIZE,
        // Archived matches pass one page (1,680 rows in Dec 2026): ask for two
        // windows at once instead of one after the other.
        2
      ),
      fetchAllPages(
        (from, to) =>
          supabase
            .from('playoff_matches')
            .select(PLAYOFF_COLUMNS)
            .not('winner_id', 'is', null)
            .order('id', { ascending: true })
            .range(from, to),
        'Failed to fetch playoff matches for the record book'
      ),
    ]);

  if (seasonsResult.error) {
    handleDatabaseError(seasonsResult.error, 'Failed to fetch seasons for the record book');
  }
  if (teamsResult.error) {
    handleDatabaseError(teamsResult.error, 'Failed to fetch teams for the record book');
  }
  if (bracketsResult.error) {
    handleDatabaseError(bracketsResult.error, 'Failed to fetch brackets for the record book');
  }

  return {
    seasons: (seasonsResult.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      startDate: row.start_date,
      endDate: row.end_date,
      isActive: row.is_active === true,
      playoffsActive: row.playoffs_active === true,
    })),
    teams: (teamsResult.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      logoUrl: row.logo_url || row.image_url || null,
    })),
    brackets: (bracketsResult.data ?? []).map((row) => ({
      id: row.id,
      seasonId: row.season_id,
      format: row.format,
    })),
    seasonStats: seasonStats.map((row): RecordSeasonStat => ({
      teamId: row.team_id,
      seasonId: row.season_id,
      champion: row.champion === true,
      runnerUp: row.runner_up === true,
      playoffRank: row.playoff_rank,
      powerScore: row.power_score,
      matchWins: row.match_wins,
      matchLosses: row.match_losses,
      divisionName: row.division_name,
      gameWins: row.game_wins,
      gameLosses: row.game_losses,
    })),
    regularMatches: mergeMatches(current, archived),
    playoffMatches: playoffs.map(toPlayoffMatch),
  };
};

/**
 * Every result of a few seasons, for a page that checks the stored records of those
 * seasons only (the Teams page, between seasons): a small part of the Record Book's read.
 *
 * @throws {DatabaseError} When any read fails: with half the results nothing can be checked.
 */
export const fetchSeasonResults = async (seasonIds: readonly string[]): Promise<SeasonResults> => {
  if (seasonIds.length === 0) return { brackets: [], regularMatches: [], playoffMatches: [] };
  const ids = [...seasonIds];
  const readMatches = (table: 'matches' | 'matches_archive') =>
    fetchAllPages(
      (from, to) =>
        supabase
          .from(table)
          .select(MATCH_COLUMNS)
          .in('season_id', ids)
          .eq('iscompleted', true)
          .order('id', { ascending: true })
          .range(from, to),
      'Failed to fetch the results of the season'
    );
  const [current, archived, playoffs] = await Promise.all([
    readMatches('matches'),
    readMatches('matches_archive'),
    fetchAllPages(
      (from, to) =>
        supabase
          .from('playoff_matches')
          // Two foreign keys join playoff_matches to brackets, so the embed names one.
          .select(
            `${PLAYOFF_COLUMNS}, brackets!playoff_matches_bracket_id_fkey!inner(id, season_id, format)`
          )
          .in('brackets.season_id', ids)
          .not('winner_id', 'is', null)
          .order('id', { ascending: true })
          .range(from, to),
      'Failed to fetch the playoff results of the season'
    ),
  ]);
  return {
    brackets: playoffs.map(({ brackets: { id, season_id, format } }) => ({
      id,
      seasonId: season_id,
      format,
    })),
    regularMatches: mergeMatches(current, archived),
    playoffMatches: playoffs.map(toPlayoffMatch),
  };
};
