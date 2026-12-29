import { BRACKET_FORMATS } from '@/constants/brackets';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages, SUPABASE_PAGE_SIZE } from '@/services/shared/pagination';
import { handleDatabaseError } from '@/utils/errorHandler';
import type {
  RecordBookSource,
  RecordPlayoffMatch,
  RecordRegularMatch,
  RecordSeasonStat,
} from '@/utils/history/recordBook';
import { uniqueSeeds } from '@/utils/seasonCard/toCardMatch';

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

const toRegularMatch = (row: MatchRow): RecordRegularMatch => ({
  id: row.id,
  seasonId: row.season_id,
  date: row.date,
  team1Id: row.team1_id,
  team2Id: row.team2_id,
  winnerId: row.winner_id,
  games: [row.team1_game_wins, row.team2_game_wins],
});

/** Seeds are optional. A missing relationship or a restricted participant
 * table must not take down the Record Book. The bracket itself is required. */
const readBrackets = async () => {
  const result = await supabase
    .from('brackets')
    .select(
      'id, season_id, format, uses_brackets_manager, participant!participant_tournament_id_fkey(team_id, position)'
    );
  if (!result.error || !['PGRST200', 'PGRST201', '42501'].includes(result.error.code))
    return result;

  const basic = await supabase
    .from('brackets')
    .select('id, season_id, format, uses_brackets_manager');
  return { ...basic, data: basic.data?.map((row) => ({ ...row, participant: [] })) ?? null };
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
      readBrackets(),
      fetchAllPages(
        (from, to) =>
          supabase
            .from('team_season_stats')
            .select(
              'team_id, season_id, champion, power_score, match_wins, match_losses, division_name, game_wins, game_losses, playoff_rank, runner_up'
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
            .select(
              'id, bracket_id, round, position, match_type, team1_id, team2_id, winner_id, team1_score, team2_score'
            )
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
      isDouble: row.format === BRACKET_FORMATS.DOUBLE,
      drawable: row.uses_brackets_manager !== false,
      seeds: uniqueSeeds(row.participant ?? []),
    })),
    seasonStats: seasonStats.map((row): RecordSeasonStat => ({
      teamId: row.team_id,
      seasonId: row.season_id,
      champion: row.champion === true,
      playoffRank: row.playoff_rank,
      runnerUp: row.runner_up === true,
      powerScore: row.power_score,
      matchWins: row.match_wins,
      matchLosses: row.match_losses,
      divisionName: row.division_name,
      gameWins: row.game_wins,
      gameLosses: row.game_losses,
    })),
    // An archive in progress can return one match twice. Keep the current
    // score and use the same ledger for totals, headlines and dated recaps.
    regularMatches: [
      ...new Map([...archived, ...current].map((row) => [row.id, row])).values(),
    ].map(toRegularMatch),
    playoffMatches: playoffs.map((row): RecordPlayoffMatch => ({
      id: row.id,
      bracketId: row.bracket_id,
      round: row.round,
      position: row.position,
      matchType: row.match_type,
      team1Id: row.team1_id,
      team2Id: row.team2_id,
      winnerId: row.winner_id,
      games: [row.team1_score, row.team2_score],
    })),
  };
};
