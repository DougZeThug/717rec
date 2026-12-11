import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { toast } from '@/hooks/useToast';
import type { TeamUpdate } from '@/services/teamSeasonStats/types';
import { batchUpdateSeasonStats } from '@/services/teamSeasonStats/updates';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { dbLog, errorLog } from '@/utils/logger';

interface UseUpdateSeasonStatsReturn {
  updateStats: (updates: TeamUpdate[]) => Promise<boolean>;
  isUpdating: boolean;
  error: Error | null;
}

/** Hook for batch-saving team season stat edits, with loading/error state and cache refresh. */
export const useUpdateSeasonStats = (): UseUpdateSeasonStatsReturn => {
  const queryClient = useQueryClient();
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  /** Save the updates and refresh affected season caches; toasts and returns false on error. */
  const updateStats = async (updates: TeamUpdate[]): Promise<boolean> => {
    if (updates.length === 0) {
      return true;
    }

    setIsUpdating(true);
    setError(null);

    try {
      dbLog(`Updating ${updates.length} team season stats...`);

      await batchUpdateSeasonStats(updates);

      // Invalidate all affected season data caches to ensure fresh data
      const seasonIds = [...new Set(updates.map((u) => u.season_id))];
      await Promise.all(
        seasonIds.map((seasonId) =>
          queryClient.invalidateQueries({ queryKey: ['season-data', seasonId] })
        )
      );

      dbLog(`Successfully updated ${updates.length} team season stats`);
      return true;
    } catch (err) {
      const errorMessage = getUIErrorMessage(err);
      errorLog('Failed to update team season stats:', err);
      setError(err instanceof Error ? err : new Error(errorMessage));

      toast({
        title: "Couldn't update season stats",
        description: errorMessage,
        variant: 'destructive',
      });

      return false;
    } finally {
      setIsUpdating(false);
    }
  };

  return {
    updateStats,
    isUpdating,
    error,
  };
};
