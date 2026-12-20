import { useQuery } from '@tanstack/react-query';

import { fetchTeamPlayoffBrackets } from '@/services/history/TeamPlayoffBracketsService';

/** Past brackets change only when an admin edits one; a long cache is safe. */
const STALE_TIME = 30 * 60 * 1000;

/**
 * The playoff brackets a team played in (for "View bracket" links on its
 * seals and its playoff history). One cached read per team; idle without an id.
 */
export const useTeamPlayoffBrackets = (teamId: string | undefined) =>
  useQuery({
    queryKey: ['team-playoff-brackets', teamId],
    queryFn: () => fetchTeamPlayoffBrackets(teamId as string),
    enabled: Boolean(teamId),
    staleTime: STALE_TIME,
  });
