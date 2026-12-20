import { supabase } from '@/integrations/supabase/client';
import type { TeamSeasonResult } from '@/types/teamAdvancedStats';
import { handleDatabaseError } from '@/utils/errorHandler';
import { assertValidUuid } from '@/utils/validation';

/**
 * A team's stored result for each season, newest season first (by start date).
 * One read of the team's own team_season_stats rows. The team page's
 * last-season cards need only these, not the full season breakdown: its match,
 * playoff, bracket and division reads made the cards arrive seconds late.
 * Each figure is mapped exactly as buildSeasonBreakdown maps it, so the cards
 * show the same values. An empty list means the team has no season row.
 *
 * @throws {DatabaseError} When the read fails
 */
export const fetchTeamSeasonResults = async (teamId: string): Promise<TeamSeasonResult[]> => {
  assertValidUuid(teamId, 'teamId');

  const { data, error } = await supabase
    .from('team_season_stats')
    .select(
      'season_id, match_wins, match_losses, power_score, champion, runner_up, playoff_rank, division_name, seasons!inner(name, start_date)'
    )
    .eq('team_id', teamId)
    .order('seasons(start_date)', { ascending: false });

  if (error) handleDatabaseError(error, 'Failed to fetch team season results');

  return (data ?? []).map((row) => ({
    seasonId: row.season_id,
    seasonName: row.seasons?.name ?? 'Unknown',
    divisionName: row.division_name || 'Unknown',
    matchWins: row.match_wins || 0,
    matchLosses: row.match_losses || 0,
    powerScore: row.power_score !== null ? row.power_score * 100 : null,
    playoffRank: row.playoff_rank,
    isChampion: row.champion || false,
    isRunnerUp: row.runner_up || false,
  }));
};
