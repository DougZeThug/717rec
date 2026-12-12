import { useQueryClient } from '@tanstack/react-query';

import { invalidateMatchRelatedQueries } from '@/hooks/matches/utils/queryCacheUtils';
import { useToast } from '@/hooks/useToast';
import { deleteMatchWithStatsReversal } from '@/services/matches/MatchWriteService';
import { Match, Team } from '@/types';
import { NotFoundError } from '@/types/errors';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { errorLog } from '@/utils/logger';

interface UseMatchDeleteProps {
  matches: Match[];
  setMatches: (matches: Match[]) => void;
  deleteMatchId: string | null;
  setDeleteMatchId: (id: string | null) => void;
  setIsDeleting: (isDeleting: boolean) => void;
}

export const useMatchDelete = ({
  matches,
  setMatches,
  deleteMatchId,
  setDeleteMatchId,
  setIsDeleting,
}: UseMatchDeleteProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleDeleteMatch = async (_teams: Team[]) => {
    if (!deleteMatchId) return false;

    try {
      setIsDeleting(true);
      const matchToDelete = matches.find((match) => match.id === deleteMatchId);

      if (!matchToDelete) {
        throw new NotFoundError('Match');
      }

      // Atomic delete + stats reversal + season stat refresh in a single transaction.
      await deleteMatchWithStatsReversal(deleteMatchId);

      // Update the matches state
      const updatedMatches = matches.filter((match) => match.id !== deleteMatchId);
      setMatches(updatedMatches);

      setDeleteMatchId(null);

      toast({
        title: 'Match deleted',
        description: 'Match has been successfully deleted.',
      });

      // Invalidate all queries to ensure data consistency
      // skipcq: JS-0098 -- `void` marks the promise as deliberately not awaited.
      void invalidateMatchRelatedQueries(queryClient);

      return true;
    } catch (error) {
      errorLog('Error deleting match:', error);
      toast({
        title: "Couldn't delete match",
        description: getUIErrorMessage(error, 'Failed to delete match'),
        variant: 'destructive',
      });
      return false;
    } finally {
      setIsDeleting(false);
    }
  };

  return {
    handleDeleteMatch,
  };
};
