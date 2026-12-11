import { useMutation, useQueryClient } from '@tanstack/react-query';

import { refreshBracketAfterEdit } from '@/hooks/playoffs/refreshBracketAfterEdit';
import { useToast } from '@/hooks/useToast';
import { bracketManagerService } from '@/services/brackets/manager';
import type { EditMatchTeamsParams } from '@/services/brackets/manager/services/BracketAdmin';
import { bracketLog, errorLog } from '@/utils/logger';

/**
 * Admin mutation hook: change the teams of an unplayed winners-bracket round 1
 * match. The service refuses any other match, a team already in another
 * match, and a screen opened before the match changed.
 */
export const usePlayoffEditMatchParticipants = (bracketId: string | null) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (params: EditMatchTeamsParams) => {
      bracketLog('usePlayoffEditMatchParticipants - calling service', { ...params });
      return bracketManagerService.editMatchParticipants(params);
    },
    onSuccess: async (result) => {
      await refreshBracketAfterEdit(queryClient, bracketId);

      toast({
        title: 'Teams updated',
        description: result.message,
      });
    },
    onError: (error: Error) => {
      errorLog('usePlayoffEditMatchParticipants - failed', error);
      toast({
        title: 'Could not update teams',
        description: error.message || 'Please try again.',
        variant: 'destructive',
      });
    },
  });
};
