import { type Query, useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * A read the page is using (it has observers) that failed and has nothing to
 * show: its section is empty because of it. A failed refresh keeps its data, so
 * it is not one of these. Nor is a read marked `silentFailure`: nothing on the
 * page is missing without it.
 */
const isUnshownFailure = (query: Query): boolean =>
  query.getObserversCount() > 0 &&
  query.state.status === 'error' &&
  query.state.data === undefined &&
  !query.meta?.silentFailure;

/** A server render has no cache to read. */
const getServerSnapshot = (): number => 0;

/**
 * How many reads on the open page failed with nothing to show, and a retry for
 * exactly those.
 *
 * Home is built from sections that each fetch for themselves, so an outage
 * fails several at once. Home uses this count to show one notice instead of a
 * line per section. It reads the query cache directly
 * (`useSyncExternalStore`), so it needs no wiring from the sections.
 */
export const useHomeLoadFailures = (): {
  failedCount: number;
  /** Refetches only the reads that failed with nothing to show. No page reload. */
  retryFailed: () => Promise<void>;
} => {
  const queryClient = useQueryClient();
  const cache = queryClient.getQueryCache();

  const subscribe = useCallback((onChange: () => void) => cache.subscribe(onChange), [cache]);
  const getSnapshot = useCallback(
    () => cache.findAll({ predicate: isUnshownFailure }).length,
    [cache]
  );
  const failedCount = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const retryFailed = useCallback(
    () => queryClient.refetchQueries({ predicate: isUnshownFailure }),
    [queryClient]
  );

  return { failedCount, retryFailed };
};
