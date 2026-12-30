import { notifyManager, useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * True when this visit has already read the league's stored results
 * (useRecordBookSource), or once a read that another page started comes in. It
 * only looks: it can never start that read, about 0.8 MB, and it brings none of its code.
 */
export const useHasRecordBook = (): boolean => {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const subscribe = useCallback(
    (onChange: () => void) => cache.subscribe(notifyManager.batchCalls(onChange)),
    [cache]
  );
  return useSyncExternalStore(
    subscribe,
    () => client.getQueryData(['record-book']) !== undefined,
    () => false
  );
};
