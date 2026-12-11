import type { QueryClient } from '@tanstack/react-query';

import { invalidateMatchRelatedQueries } from '@/hooks/matches/utils/queryCacheUtils';

/**
 * Refreshes everything a bracket edit (Edit teams, losers-bracket swap or
 * rearrange) can change. Many matches can move at once, so whole roots are
 * refreshed, not single matches. The open score editor reads
 * ['brackets-manager-match', id]; left stale, it would keep showing the old
 * teams and save a score against the wrong team.
 *
 * The match refresh already marks ['bracket-data', …] stale, so it is not
 * invalidated again here. The open bracket is refetched at the end because
 * invalidation only re-reads screens that are on show.
 */
export const refreshBracketAfterEdit = async (
  queryClient: QueryClient,
  bracketId: string | null
): Promise<void> => {
  await invalidateMatchRelatedQueries(queryClient);
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['brackets'] }),
    // A bracket change can complete a bracket, and the overview list filters
    // by completed state; its key does not start with 'brackets'.
    queryClient.invalidateQueries({ queryKey: ['playoffs-brackets-overview'] }),
    queryClient.invalidateQueries({ queryKey: ['brackets-manager-match'] }),
    queryClient.invalidateQueries({ queryKey: ['loser-swap-eligibility'] }),
    queryClient.invalidateQueries({ queryKey: ['loser-rearrange-board', bracketId] }),
    queryClient.invalidateQueries({ queryKey: ['edit-teams-eligibility'] }),
    ...(bracketId
      ? [queryClient.invalidateQueries({ queryKey: ['bracket-info', bracketId] })]
      : []),
  ]);

  if (bracketId) {
    await queryClient.refetchQueries({ queryKey: ['bracket-data', bracketId] });
  }
};
