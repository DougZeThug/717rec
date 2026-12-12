import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { refreshBracketAfterEdit } from '@/hooks/playoffs/refreshBracketAfterEdit';
import { useToast } from '@/hooks/useToast';
import { bracketManagerService } from '@/services/brackets/manager';
import type { SwapLoserSlotsParams } from '@/services/brackets/manager/services/BracketAdmin';
import { bracketLog, errorLog } from '@/utils/logger';

/**
 * Whether a losers-bracket match can take part in a same-round team swap, plus
 * the movable teams and the sibling slots they could trade with. Drives the
 * visibility and contents of the swap dialog; the service re-validates on save.
 */
export const useLoserSwapEligibility = (matchId: number | null) =>
  useQuery({
    queryKey: ['loser-swap-eligibility', matchId],
    queryFn: () => bracketManagerService.checkLoserSwapEligibility(matchId as number),
    enabled: matchId !== null,
  });

/**
 * Admin mutation hook: swap two opponent slots between two losers-bracket
 * matches in the same round — for recording hand-seeded losers brackets.
 */
export const usePlayoffSwapLoserSlots = (bracketId: string | null) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (params: SwapLoserSlotsParams) => {
      bracketLog('usePlayoffSwapLoserSlots - calling service', { ...params });
      return bracketManagerService.adminSwapLoserBracketSlots(params);
    },
    onSuccess: async (result) => {
      await refreshBracketAfterEdit(queryClient, bracketId);

      toast({
        title: 'Teams moved',
        description: result.message,
      });
    },
    onError: (error: Error) => {
      errorLog('usePlayoffSwapLoserSlots - failed', error);
      toast({
        title: 'Could not move teams',
        description: error.message || 'Please try again.',
        variant: 'destructive',
      });
    },
  });
};
