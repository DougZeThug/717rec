import { useQuery } from '@tanstack/react-query';

import { LiveScoredMatchesService } from '@/services/liveScoring/LiveScoredMatchesService';
import { liveRefetchInterval } from '@/utils/leagueNight';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';

const NO_PROGRESS: ReadonlyMap<string, LiveProgress> = new Map();

/**
 * Live progress of matches that have no official result: started, or decided and
 * waiting for an admin. Without it such a match reads as never played.
 *
 * Read again on every visit, because the scorer comes back here from the live
 * page, and as often as the Schedule's matches. A failed read only means the plain labels, so it shows no message and
 * `silentFailure` keeps it out of Home's outage notice (useHomeLoadFailures).
 */
export const useLiveProgress = (matchIds: string[]): ReadonlyMap<string, LiveProgress> => {
  const sortedIds = [...matchIds].sort();
  const { data } = useQuery({
    queryKey: ['live-progress', sortedIds],
    queryFn: () => LiveScoredMatchesService.fetchLiveProgress(sortedIds),
    enabled: sortedIds.length > 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
    // Wrapped: TanStack passes the query as the first argument.
    refetchInterval: () => liveRefetchInterval(),
    // One match gets its result: the others keep their label while the rest is read.
    placeholderData: (previous) => previous,
    meta: { silentFailure: true },
  });
  return data ?? NO_PROGRESS;
};
