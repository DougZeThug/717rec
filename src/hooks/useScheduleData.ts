import { useQuery, useQueryClient } from '@tanstack/react-query';

import { fetchScheduleMatches } from '@/services/matches/MatchReadService';
import { liveRefetchInterval } from '@/utils/leagueNight';
import { errorLog, scheduleLog } from '@/utils/logger';
import { isMatchCompleted } from '@/utils/matchStatus';
import { type RawMatchRow, transformDatabaseMatches } from '@/utils/matchTransformers';

export const useScheduleData = () => {
  const queryClient = useQueryClient();
  const {
    data: matchesData,
    isLoading: matchesLoading,
    isError: matchesError,
    error: matchesErrorObj,
    refetch,
    dataUpdatedAt: matchesUpdatedAt,
    isFetching: matchesFetching,
  } = useQuery({
    queryKey: ['matches', 'schedule'],
    queryFn: async () => {
      scheduleLog('Fetching matches data');

      const data = await fetchScheduleMatches();

      if (!data.length) {
        scheduleLog('No matches found for active season');
        return [];
      }

      scheduleLog(
        `Fetched ${data.length} matches (${data.filter(isMatchCompleted).length} completed)`
      );

      // Use centralized transformer with team details
      const transformedMatches = transformDatabaseMatches(data as RawMatchRow[], {
        normalizeDate: false,
      });

      // Filter out matches with missing team details (safety check for race conditions)
      const validMatches = transformedMatches.filter((match) => {
        const hasTeam1 = match.team1Details?.name;
        const hasTeam2 = match.team2Details?.name;

        if (!hasTeam1 || !hasTeam2) {
          errorLog('Match missing team details:', {
            matchId: match.id,
            team1Id: match.team1Id,
            team2Id: match.team2Id,
            hasTeam1Details: Boolean(hasTeam1),
            hasTeam2Details: Boolean(hasTeam2),
          });
          return false;
        }

        return true;
      });

      scheduleLog(
        `Returning ${validMatches.length} matches with complete team data (filtered out ${transformedMatches.length - validMatches.length})`
      );

      return validMatches;
    },
    // Scores come in while people watch. These used to be off ("trust the
    // cache"), so a page left open, or opened again from the cache, showed the
    // night as it was an hour ago with nothing to say so.
    refetchOnWindowFocus: true,
    refetchOnMount: true,
    // Wrapped: TanStack passes the query as the first argument.
    refetchInterval: () => liveRefetchInterval(), // every minute on league night
    staleTime: 0, // Always fresh - instant updates
  });

  /** Reads the matches again, and how far live scoring is with the open ones. */
  const refetchMatches = () => {
    void queryClient.invalidateQueries({ queryKey: ['live-progress'] });
    return refetch();
  };

  // Process and separate upcoming vs completed matches
  const upcomingMatches = matchesData?.filter((match) => !isMatchCompleted(match)) || [];
  const completedMatches = matchesData?.filter(isMatchCompleted) || [];

  // Sort upcoming matches by date (closest first), unscheduled ones last.
  // Both undated gives Infinity - Infinity, which is NaN, and a comparator has
  // to return a number - so say they are equal and keep the order they came in.
  upcomingMatches.sort((a, b) => {
    const dateA = a.date ? new Date(a.date).getTime() : Infinity;
    const dateB = b.date ? new Date(b.date).getTime() : Infinity;
    if (dateA === dateB) return 0;
    return dateA - dateB;
  });

  // Sort completed matches by date (most recent first), unscheduled ones last.
  completedMatches.sort((a, b) => {
    const dateA = a.date ? new Date(a.date).getTime() : -Infinity;
    const dateB = b.date ? new Date(b.date).getTime() : -Infinity;
    if (dateA === dateB) return 0;
    return dateB - dateA;
  });

  return {
    matchesData,
    matchesLoading,
    matchesError,
    matchesErrorMessage: matchesErrorObj instanceof Error ? matchesErrorObj.message : null,
    refetchMatches,
    matchesUpdatedAt,
    matchesFetching,
    upcomingMatches,
    completedMatches,
  };
};
