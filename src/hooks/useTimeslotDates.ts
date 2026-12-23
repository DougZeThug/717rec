import { useQuery } from '@tanstack/react-query';

import { TimeslotService } from '@/services/timeslots/TimeslotService';

/**
 * Every night that has posted timeslots, as 'yyyy-MM-dd' strings, newest first.
 *
 * The schedule page's date list is otherwise built from matches alone, so a
 * night whose slots are posted but whose matches are not created yet would be
 * invisible — and the page would open on last week.
 */
export const useTimeslotDates = () => {
  const query = useQuery({
    queryKey: ['timeslot-dates'],
    queryFn: () => TimeslotService.fetchTimeslotDates(),
    placeholderData: (prev) => prev,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10_000),
  });

  // Offline the read waits for the network. The nights are not known then: not
  // an empty list, and not a loading view that may never end.
  const isWaitingOffline = query.isPending && query.isPaused;
  // Only a read with nothing to show. After a failed refresh the nights stay.
  const readError = query.isLoadingError ? query.error.message : null;

  return {
    timeslotDates: query.data ?? [],
    isLoading: query.isLoading,
    error: isWaitingOffline ? 'No network connection' : readError,
    refetch: query.refetch,
  };
};
