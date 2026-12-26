import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { TeamUpdate } from '@/services/teamSeasonStats/types';
import { batchUpdateSeasonStats } from '@/services/teamSeasonStats/updates';
import { PartialSaveError } from '@/types/errors';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { dbLog, errorLog } from '@/utils/logger';

/** What a save did. `failedTeamIds` is empty when every team was saved. */
interface SaveOutcome {
  failedTeamIds: readonly string[];
  /** Why, in words for the screen. */
  reason?: string;
}

interface UseUpdateSeasonStatsReturn {
  updateStats: (updates: TeamUpdate[]) => Promise<SaveOutcome>;
  isUpdating: boolean;
}

/** Hook for batch-saving team season stat edits, with a loading state and cache refresh. */
export const useUpdateSeasonStats = (): UseUpdateSeasonStatsReturn => {
  const queryClient = useQueryClient();
  const [isUpdating, setIsUpdating] = useState(false);

  /**
   * Saves the updates and reads the seasons again, also after a failure: some
   * teams can be saved when others are not. The caller tells the user.
   */
  const updateStats = async (updates: TeamUpdate[]): Promise<SaveOutcome> => {
    if (updates.length === 0) return { failedTeamIds: [] };

    setIsUpdating(true);
    try {
      let outcome: SaveOutcome = { failedTeamIds: [] };
      try {
        await batchUpdateSeasonStats(updates);
        dbLog(`Successfully updated ${updates.length} team season stats`);
      } catch (err) {
        errorLog('Failed to update team season stats:', err);
        outcome =
          err instanceof PartialSaveError
            ? { failedTeamIds: err.failedIds, reason: getUIErrorMessage(err.reason) }
            : { failedTeamIds: updates.map((u) => u.team_id), reason: getUIErrorMessage(err) };
      }

      const seasonIds = [...new Set(updates.map((u) => u.season_id))];
      await Promise.all(
        seasonIds.map((seasonId) =>
          queryClient.invalidateQueries({ queryKey: ['season-data', seasonId] })
        )
      );
      return outcome;
    } finally {
      setIsUpdating(false);
    }
  };

  return { updateStats, isUpdating };
};
