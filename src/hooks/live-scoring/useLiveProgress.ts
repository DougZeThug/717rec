import { useQuery } from '@tanstack/react-query';

import { LiveScoredMatchesService } from '@/services/liveScoring/LiveScoredMatchesService';
import { liveRefetchInterval } from '@/utils/leagueNight';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';

/** One answer about live scores: the matches it was asked about, and how far each one is. */
interface LiveAnswer {
  ids: string[];
  progress: ReadonlyMap<string, LiveProgress>;
}

const NO_ANSWER: LiveAnswer = { ids: [], progress: new Map() };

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
 * `checkedIds` are the matches an answer is there for. While a new list of
 * matches is read, the old answer stays for the ones that were in it, so their
 * labels do not flicker. A match that is new in the list is not checked yet: no
 * screen may ask for its score.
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
  /** The matches the last answer covers. Empty after a failed read. */
  checkedIds: ReadonlySet<string>;
  /** Every one of these matches is checked. */
  isKnown: boolean;
} => {
  const sortedIds = [...matchIds].sort();
  const { data, isError, isPaused, isPending, isFetching, errorUpdateCount, refetch } = useQuery({
    queryKey: ['live-progress', sortedIds],
    queryFn: async (): Promise<LiveAnswer> => ({
      ids: sortedIds,
      progress: await LiveScoredMatchesService.fetchLiveProgress(sortedIds),
    }),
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
  const { ids, progress } = data ?? NO_ANSWER;
  const checkedIds = new Set(isUnknown ? [] : ids);
  return {
    liveProgress: progress,
    checkedIds,
    isKnown: !isUnknown && sortedIds.every((id) => checkedIds.has(id)),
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
