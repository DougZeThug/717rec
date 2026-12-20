import { supabase } from '@/integrations/supabase/client';
import { handleDatabaseError } from '@/utils/errorHandler';

/** One stored title: a team_season_stats row with champion = true. */
export interface ChampionFlag {
  teamId: string;
  seasonId: string;
  /** A title row also flagged runner-up contradicts itself. */
  runnerUp: boolean;
}

/**
 * Every stored title, one small read (one row per bracket ever won). The
 * playoff archive names a bracket's champion only when its stored winner
 * matches one of these rows (groupArchive.ts).
 *
 * @throws {DatabaseError} When the read fails
 */
export const fetchChampionFlags = async (): Promise<ChampionFlag[]> => {
  const { data, error } = await supabase
    .from('team_season_stats')
    .select('team_id, season_id, runner_up')
    .eq('champion', true);

  if (error) handleDatabaseError(error, 'Failed to fetch champion flags');

  return (data ?? []).map((row) => ({
    teamId: row.team_id,
    seasonId: row.season_id,
    runnerUp: row.runner_up === true,
  }));
};
