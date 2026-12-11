import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { refreshBracketAfterEdit } from '@/hooks/playoffs/refreshBracketAfterEdit';
import { useToast } from '@/hooks/useToast';
import { bracketManagerService } from '@/services/brackets/manager';
import type { SlotAssignment } from '@/services/brackets/manager/services/BracketAdmin';
import { bracketLog, errorLog } from '@/utils/logger';

/**
 * The "Rearrange Teams" board for a bracket's losers bracket: every match
 * classified as movable or locked (with plain-language reasons) plus the
 * snapshot the pure simulation runs against for live validation. Fetched only
 * while the rearrange screen is open.
 */
export const useLoserRearrangeBoard = (bracketId: string | null, enabled: boolean) =>
  useQuery({
    queryKey: ['loser-rearrange-board', bracketId],
    queryFn: () => bracketManagerService.getLoserRearrangeBoard(bracketId as string),
    enabled: enabled && bracketId !== null,
    // The screen edits against this board as a stable working copy: a
    // background refetch mid-drag would swap the board (and the concurrency
    // token derived from it) underneath the admin. Never refetch while the
    // screen is open; never serve a cached board on reopen.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

export interface ApplyRearrangeInput {
  /** The desired occupancy of every movable spot. */
  assignments: SlotAssignment[];
  /**
   * The occupancy the screen was loaded with — the optimistic-concurrency
   * token. The save is refused if the bracket no longer matches it.
   */
  baseline: SlotAssignment[];
}

/**
 * Admin mutation hook: apply a whole losers-bracket rearrangement in one
 * batch. Many matches can change (walkovers recomputed, automatic
 * advancements moved), so refreshBracketAfterEdit refreshes whole roots.
 */
export const usePlayoffApplyRearrange = (bracketId: string | null) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ assignments, baseline }: ApplyRearrangeInput) => {
      bracketLog('usePlayoffApplyRearrange - calling service', {
        bracketId,
        assignments: assignments.length,
      });
      return bracketManagerService.applyLoserBracketRearrange(
        bracketId as string,
        assignments,
        baseline
      );
    },
    onSuccess: async (result) => {
      await refreshBracketAfterEdit(queryClient, bracketId);

      toast({
        title: 'Teams rearranged',
        description: result.message,
      });
    },
    onError: (error: Error) => {
      errorLog('usePlayoffApplyRearrange - failed', error);
      toast({
        title: 'Could not rearrange teams',
        description: error.message || 'Please try again.',
        variant: 'destructive',
      });
    },
  });
};
