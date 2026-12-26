import { supabase } from '@/integrations/supabase/client';
import { NotFoundError, PartialSaveError } from '@/types/errors';
import { handleDatabaseError } from '@/utils/errorHandler';
import { dbLog, errorLog } from '@/utils/logger';

import type { TeamUpdate } from './types';

/** Writes the archive's division name. */
const updateArchive = async (
  { team_id, season_id }: TeamUpdate,
  divisionname: string | null
): Promise<void> => {
  const { error } = await supabase
    .from('team_details_archive')
    .update({ divisionname })
    .eq('team_id', team_id)
    .eq('season_id', season_id)
    .select('team_id');

  if (error) handleDatabaseError(error, `Failed to update team_details_archive for ${team_id}`);
};

/** Writes the season's division and place. */
const updateSeasonStats = async (update: TeamUpdate): Promise<void> => {
  const { data: statsData, error: statsError } = await supabase
    .from('team_season_stats')
    .update({
      division_name: update.division_name,
      playoff_rank: update.playoff_rank,
    })
    .eq('team_id', update.team_id)
    .eq('season_id', update.season_id)
    .select('team_id');

  if (statsError) {
    handleDatabaseError(statsError, `Failed to update team_season_stats for ${update.team_id}`);
  }

  if (!statsData || statsData.length === 0) {
    errorLog('Update verification failed for team_season_stats:', {
      team_id: update.team_id,
      season_id: update.season_id,
      division_name: update.division_name,
    });
    throw new NotFoundError('TeamSeasonStats', update.team_id);
  }
};

/**
 * Saves one team: the archive first, then team_season_stats. The History editor
 * reads team_season_stats, so a team whose save stopped halfway still shows as
 * not saved there. The archive's old name goes back too, for an admin who gives
 * the edit up instead. That can fail as well, or the stats can be written with
 * their answer lost, so the editor keeps every failed team until a save works:
 * saving it again repairs both tables.
 */
const updateTeam = async (update: TeamUpdate): Promise<void> => {
  const { data: archived, error: readError } = await supabase
    .from('team_details_archive')
    .select('divisionname')
    .eq('team_id', update.team_id)
    .eq('season_id', update.season_id)
    .maybeSingle();
  if (readError) {
    handleDatabaseError(readError, `Failed to read team_details_archive for ${update.team_id}`);
  }

  await updateArchive(update, update.division_name);
  try {
    await updateSeasonStats(update);
  } catch (error) {
    if (archived) {
      await updateArchive(update, archived.divisionname).catch((undoError: unknown) =>
        errorLog('Failed to put the archived division back:', undoError)
      );
    }
    throw error;
  }
};

/**
 * Batch update team_season_stats and team_details_archive for a list of team updates.
 * Processes in batches of 10 in parallel. Every team is tried, and nothing is
 * still being written when this returns or throws.
 * @throws {PartialSaveError} With the ids of the teams that were not saved
 */
export const batchUpdateSeasonStats = async (updates: TeamUpdate[]): Promise<void> => {
  if (updates.length === 0) {
    return;
  }

  dbLog(`Updating ${updates.length} team season stats...`);

  const batchSize = 10;
  const failedIds: string[] = [];
  let firstError: unknown;

  for (let i = 0; i < updates.length; i += batchSize) {
    const batch = updates.slice(i, i + batchSize);
    const results = await Promise.allSettled(batch.map(updateTeam));
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') return;
      firstError ??= result.reason;
      failedIds.push(batch[index].team_id);
    });
  }

  if (failedIds.length > 0) throw new PartialSaveError(failedIds, firstError);

  dbLog(`Successfully updated ${updates.length} team season stats`);
};

export type { TeamUpdate };
