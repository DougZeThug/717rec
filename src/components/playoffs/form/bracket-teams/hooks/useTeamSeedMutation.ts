import { useMutation, useQueryClient } from '@tanstack/react-query';

import { PLAYOFF_TEAMS_QUERY_KEY } from '@/hooks/playoffs/usePlayoffTeams';
import { useToast } from '@/hooks/useToast';
import {
  bulkUpdateTeamSeeds,
  resetDivisionSeeds as resetDivisionSeedsService,
  updateTeamSeed,
} from '@/services/teams/TeamSeedService';
import type { BulkTeamSeedUpdateResult, TeamSeedUpdateResult } from '@/types/seeding';
import { errorLog } from '@/utils/logger';

import { formatUserError, withRetry } from '../utils/mutationErrorHandling';

export interface TeamSeedUpdate {
  teamId: string;
  seed: number | null;
}

export interface BulkSeedUpdateParams {
  updates: TeamSeedUpdate[];
  divisionId: string;
}

/**
 * Hook for updating team seeds in the database
 */
export const useTeamSeedMutation = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Single team seed update with retry logic
  const updateSingleTeamSeed = useMutation<TeamSeedUpdateResult, Error, TeamSeedUpdate>({
    mutationFn: ({ teamId, seed }) => {
      return withRetry(async () => {
        return await updateTeamSeed(teamId, seed);
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PLAYOFF_TEAMS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['seed-validation'] });
    },
    onError: (error) => {
      errorLog('Failed to update team seed:', error);
      toast({
        title: "Couldn't update the seed",
        description: formatUserError(error, 'Seed update'),
        variant: 'destructive',
      });
    },
  });

  // Bulk seed updates
  const bulkUpdateSeeds = useMutation<BulkTeamSeedUpdateResult[], Error, BulkSeedUpdateParams>({
    mutationFn: async ({ updates, divisionId: _divisionId }) => {
      return await bulkUpdateTeamSeeds(updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PLAYOFF_TEAMS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['seed-validation'] });
      toast({
        title: 'Seeds updated',
        variant: 'success',
        description: 'Team seeds updated successfully.',
      });
    },
    onError: (error) => {
      errorLog('Failed to bulk update seeds:', error);
      toast({
        title: "Couldn't update the seeds",
        description: formatUserError(error, 'Bulk seed update'),
        variant: 'destructive',
      });
    },
  });

  // Reset all seeds in a division to automatic
  const resetDivisionSeeds = useMutation<
    Awaited<ReturnType<typeof resetDivisionSeedsService>>,
    Error,
    string
  >({
    mutationFn: async (divisionId) => {
      return await resetDivisionSeedsService(divisionId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PLAYOFF_TEAMS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['seed-validation'] });
      toast({
        title: 'Seeds reset',
        variant: 'success',
        description: 'All seeds reset to automatic.',
      });
    },
    onError: (error) => {
      errorLog('Failed to reset seeds:', error);
      toast({
        title: "Couldn't reset the seeds",
        description: formatUserError(error, 'Seed reset'),
        variant: 'destructive',
      });
    },
  });

  return {
    updateSingleTeamSeed,
    bulkUpdateSeeds,
    resetDivisionSeeds,
    isUpdating:
      updateSingleTeamSeed.isPending || bulkUpdateSeeds.isPending || resetDivisionSeeds.isPending,
  };
};
