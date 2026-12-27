import { useQuery } from '@tanstack/react-query';

import { fetchTeamDetails } from '@/services/teams/TeamFetchService';
import { liveRefetchInterval } from '@/utils/leagueNight';

export const useTeamDetails = (teamId: string | undefined) => {
  const teamQuery = useQuery({
    queryKey: ['team-details', teamId],
    queryFn: () => (teamId ? fetchTeamDetails(teamId) : Promise.resolve(null)),
    enabled: Boolean(teamId),
    // Read as the team's matches are (useTeamMatches): the record on the page
    // must not be older than the results beside it.
    staleTime: 0,
    refetchInterval: () => liveRefetchInterval(),
  });

  return {
    team: teamQuery.data,
    isLoading: teamQuery.isLoading,
    // A failed fetch is not the same as "no such team": the page needs both to
    // tell a dropped connection from a wrong address.
    error: teamQuery.error,
    isError: teamQuery.isError,
    refetch: teamQuery.refetch,
  };
};
