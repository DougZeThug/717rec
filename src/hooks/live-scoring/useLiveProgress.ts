import { useQuery } from '@tanstack/react-query';

import { LiveScoredMatchesService } from '@/services/liveScoring/LiveScoredMatchesService';
import { liveRefetchInterval } from '@/utils/leagueNight';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';

const NO_PROGRESS: ReadonlyMap<string, LiveProgress> = new Map();

/** What a screen needs to say that live scores could not be read, and to offer another try. */
export interface LiveCheck {
  retry: () => void;
  isRetrying: boolean;
}

/**
 * Live progress of matches that have no official result: started, or decided and
 * waiting for an admin. Without it such a match reads as never played.
 *
 * `failedCheck` is set while the last read gave no answer (it failed, or it
 * waits for a signal). Then a match with no progress may still be over, so a
 * screen that names the next match or asks for a score must say so.
 *
 * Read again on every visit, because the scorer comes back here from the live
 * page, and as often as the Schedule's matches. `silentFailure` keeps a failed
 * read out of Home's outage notice (useHomeLoadFailures).
 */
export const useLiveProgressCheck = (
  matchIds: string[]
): {
  liveProgress: ReadonlyMap<string, LiveProgress>;
  failedCheck: LiveCheck | null;
  /** The last read answered for these matches. False too while the first one is still out. */
  isKnown: boolean;
  /** The first read is still out: a match may turn out to be over. */
  isChecking: boolean;
} => {
  const sortedIds = [...matchIds].sort();
  const {
    data,
    isError,
    isPaused,
    isPending,
    isPlaceholderData,
    isFetching,
    errorUpdateCount,
    refetch,
  } = useQuery({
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
  // A new try after a first failure is "pending" again: the notice stays until
  // it is answered, so the button does not vanish under the reader's finger.
  const isUnknown = isError || isPaused || (isPending && errorUpdateCount > 0);
  return {
    liveProgress: data ?? NO_PROGRESS,
    isKnown: data !== undefined && !isPlaceholderData && !isUnknown,
    isChecking: sortedIds.length > 0 && isPending && !isUnknown,
    failedCheck: isUnknown
      ? {
          retry: () => {
            refetch().catch(() => undefined);
          },
          isRetrying: isFetching,
        }
      : null,
  };
};

/** The live progress alone, for a screen where a failed read only means the plain labels. */
export const useLiveProgress = (matchIds: string[]): ReadonlyMap<string, LiveProgress> =>
  useLiveProgressCheck(matchIds).liveProgress;
