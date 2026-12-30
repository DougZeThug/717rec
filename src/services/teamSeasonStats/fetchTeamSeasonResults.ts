import { DROPOUT_DIVISIONS } from '@/constants/dropoutDivisions';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/services/shared/pagination';
import type { LeagueSeasonResult, TeamSeasonResult } from '@/types/teamAdvancedStats';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { handleDatabaseError } from '@/utils/errorHandler';
import { newestSeasonFirst } from '@/utils/teamDetailsUtils/lastSeason';
import { assertValidUuid } from '@/utils/validation';

// The stored figures of one team season, with the season's name and start date.
const RESULT_COLUMNS =
  'season_id, match_wins, match_losses, game_wins, game_losses, power_score, champion, runner_up, playoff_rank, division_name, seasons!inner(name, start_date, is_active, playoffs_active)';

interface SeasonResultRow {
  season_id: string;
  match_wins: number | null;
  match_losses: number | null;
  game_wins: number | null;
  game_losses: number | null;
  power_score: number | null;
  champion: boolean | null;
  runner_up: boolean | null;
  playoff_rank: number | null;
  division_name: string | null;
  seasons: {
    name: string;
    start_date: string | null;
    is_active: boolean | null;
    playoffs_active: boolean | null;
  } | null;
}

/**
 * One stored row as the last-season cards read it. Each figure is mapped
 * exactly as buildSeasonBreakdown maps it, so the cards show the same values.
 * A team that dropped out is stored as Hidden, a word for admins: its real
 * division comes from Doug's list, with no extra read.
 */
const toTeamSeasonResult = (teamId: string, row: SeasonResultRow): TeamSeasonResult => ({
  seasonId: row.season_id,
  seasonName: row.seasons?.name ?? 'Unknown',
  divisionName:
    (isHiddenDivisionName(row.division_name)
      ? DROPOUT_DIVISIONS[`${teamId}_${row.season_id}`]
      : row.division_name) || 'Unknown',
  matchWins: row.match_wins || 0,
  matchLosses: row.match_losses || 0,
  gameWins: row.game_wins || 0,
  gameLosses: row.game_losses || 0,
  powerScore: row.power_score !== null ? row.power_score * 100 : null,
  playoffRank: row.playoff_rank,
  isChampion: row.champion || false,
  isRunnerUp: row.runner_up || false,
});

/**
 * A team's stored result for each season, newest season first: the same order,
 * tie-break included, as the Teams page (newestSeasonFirst), so both pages
 * name the same last season. One read of the team's own team_season_stats rows. The team page's
 * last-season cards need only these, not the full season breakdown: its match,
 * playoff, bracket and division reads made the cards arrive seconds late.
 * An empty list means the team has no season row.
 *
 * @throws {DatabaseError} When the read fails
 */
export const fetchTeamSeasonResults = async (teamId: string): Promise<TeamSeasonResult[]> => {
  assertValidUuid(teamId, 'teamId');

  const { data, error } = await supabase
    .from('team_season_stats')
    .select(RESULT_COLUMNS)
    .eq('team_id', teamId)
    .order('seasons(start_date)', { ascending: false });

  if (error) handleDatabaseError(error, 'Failed to fetch team season results');

  return (data ?? [])
    .map((row) => ({
      ...toTeamSeasonResult(teamId, row),
      seasonStartDate: row.seasons?.start_date ?? null,
    }))
    .sort(newestSeasonFirst)
    .map(({ seasonStartDate: _date, ...result }) => result);
};

/**
 * Every team's stored result for each season (the Teams page's last-season
 * cards). One paged read of team_season_stats, whatever the number of teams,
 * in a unique order (season, then team) so no row is lost between pages. The
 * rows are NOT newest first: sort them by seasonStartDate before picking.
 *
 * @throws {DatabaseError} When any page fails: a partial list would show a
 *   team's older season as its last one.
 */
export const fetchAllTeamSeasonResults = async (): Promise<LeagueSeasonResult[]> => {
  const rows = await fetchAllPages(
    (from, to) =>
      supabase
        .from('team_season_stats')
        .select(`team_id, ${RESULT_COLUMNS}`)
        .order('season_id', { ascending: true })
        .order('team_id', { ascending: true })
        .range(from, to),
    'Failed to fetch season results for the teams'
  );

  return rows.map((row) => ({
    ...toTeamSeasonResult(row.team_id, row),
    teamId: row.team_id,
    seasonStartDate: row.seasons?.start_date ?? null,
    isOver: row.seasons?.is_active !== true && row.seasons?.playoffs_active !== true,
  }));
};
