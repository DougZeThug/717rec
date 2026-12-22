import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';

import { fetchMatchTimeslots } from '@/services/matches/MatchReadService';
import { TimeslotTransformer } from '@/services/timeslots/TimeslotTransformer';
import { TeamTimeslot } from '@/types';
import { scheduleLog } from '@/utils/logger';

// Filter function to show only primary timeslots for each team
const filterToPrimaryTimeslots = (data: TeamTimeslot[]): TeamTimeslot[] => {
  return data.filter((timeslot) => {
    // Include legacy single timeslots (not back-to-back)
    if (!timeslot.is_back_to_back) return true;

    // For back-to-back, only include the primary slot (sequence 1)
    return timeslot.match_sequence === 1;
  });
};

const NO_TIMESLOTS: TeamTimeslot[] = [];

export const useMatchTimeslots = (date: Date | null) => {
  const query = useQuery({
    queryKey: ['match-timeslots', date ? format(date, 'yyyy-MM-dd') : null],
    queryFn: async () => {
      if (!date) {
        return { timeslots: [], groupedTimeslots: {} };
      }

      const formattedDate = format(date, 'yyyy-MM-dd');
      scheduleLog('Fetching timeslots for date:', formattedDate);

      const rawData = await fetchMatchTimeslots(formattedDate);

      scheduleLog('Timeslots raw data:', rawData);

      // Normalize raw rows to the TeamTimeslot type
      const formattedData: TeamTimeslot[] = TimeslotTransformer.formatTimeslotResponse(rawData);

      scheduleLog('Formatted timeslots data:', formattedData);

      // Filter to show only primary timeslots
      const filteredData = filterToPrimaryTimeslots(formattedData);
      scheduleLog('Filtered timeslots (primary only):', filteredData);

      // Group timeslots by timeslot value
      const grouped = filteredData.reduce((acc: Record<string, TeamTimeslot[]>, curr) => {
        if (!curr.timeslot) return acc;

        if (!acc[curr.timeslot]) {
          acc[curr.timeslot] = [];
        }

        acc[curr.timeslot].push(curr);
        return acc;
      }, {});

      // Sort the timeslots object by keys (time values)
      const sortedGrouped = Object.keys(grouped)
        .sort()
        .reduce((acc: Record<string, TeamTimeslot[]>, key) => {
          acc[key] = grouped[key];
          return acc;
        }, {});

      scheduleLog('Grouped timeslots:', sortedGrouped);

      return {
        // Every row, so a team's second back-to-back start time is there too.
        timeslots: formattedData,
        groupedTimeslots: sortedGrouped,
      };
    },
    enabled: Boolean(date),
    staleTime: 60_000, // 60s — data is fresh for the polling interval
    refetchInterval: () => {
      // Pause polling when the tab is hidden or the device is offline
      if (typeof document !== 'undefined' && document.hidden) return false;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
      return 60_000;
    },
    // No placeholderData: another night is another key, and the old night's
    // teams must not stand under the new date. A refetch of the same night
    // keeps its data by itself.
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10_000),
  });

  return {
    timeslots: query.data?.timeslots ?? NO_TIMESLOTS,
    groupedTimeslots: query.data?.groupedTimeslots || {},
    // isPending, not isLoading: offline the read waits, and "nothing scheduled"
    // would be a guess about a night that never loaded.
    isLoading: Boolean(date) && query.isPending,
    // Only a read with nothing to show. After a failed refresh the rows stay.
    error: query.isLoadingError ? query.error.message : null,
    refetch: query.refetch,
  };
};
