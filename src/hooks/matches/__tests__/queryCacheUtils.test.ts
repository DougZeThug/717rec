import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { batchInvalidateQueries, invalidateMatchRelatedQueries } from '../utils/queryCacheUtils';

vi.mock('@/utils/logger', () => ({
  cacheLog: vi.fn(),
}));

describe('match query cache utilities', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.clearAllMocks();
  });

  it('marks team queries stale by prefix and leaves unrelated queries alone', async () => {
    queryClient.setQueryData(['teams', 'season-1'], [{ id: 'team-1' }]);
    queryClient.setQueryData(['team-details', 'team-1'], { id: 'team-1' });
    queryClient.setQueryData(['messages'], [{ id: 'message-1' }]);

    await invalidateMatchRelatedQueries(queryClient);

    const cache = queryClient.getQueryCache();
    expect(cache.find({ queryKey: ['teams', 'season-1'] })?.state.isInvalidated).toBe(true);
    expect(cache.find({ queryKey: ['team-details', 'team-1'] })?.state.isInvalidated).toBe(true);
    expect(cache.find({ queryKey: ['messages'] })?.state.isInvalidated).toBe(false);
  });

  it('invalidates all match, rankings, career, schedule, head-to-head, and playoff caches', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    await invalidateMatchRelatedQueries(queryClient);

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['matches'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['teams'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['team-details'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['team-matches'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['careerRankings'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['team-totals'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['season-opponent-history'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['season-data'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['match-head-to-head'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['batch-head-to-head'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bracket-data'] });
  });

  it.each([
    'league-division-matchups',
    'team-season-breakdown',
    'team-badges',
    'all-team-badges',
    'power-score-trends',
    'team-power-scores',
    'weekly-recap',
  ])('refreshes %s after a score change', async (root) => {
    queryClient.setQueryData([root, 'season-1'], { cached: true });

    await invalidateMatchRelatedQueries(queryClient);

    expect(
      queryClient.getQueryCache().find({ queryKey: [root, 'season-1'] })?.state.isInvalidated
    ).toBe(true);
  });

  it('does not read rankings snapshots from React Query cache for persistence', async () => {
    const getQueryDataSpy = vi.spyOn(queryClient, 'getQueryData');
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    await invalidateMatchRelatedQueries(queryClient);

    expect(getQueryDataSpy).not.toHaveBeenCalledWith(['rankings']);
    expect(setTimeoutSpy).not.toHaveBeenCalled();
  });

  it('batch invalidates only the requested top-level query keys', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    await batchInvalidateQueries(queryClient, ['matches', 'playoff-matches']);

    expect(invalidateSpy).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).toHaveBeenNthCalledWith(1, { queryKey: ['matches'] });
    expect(invalidateSpy).toHaveBeenNthCalledWith(2, { queryKey: ['playoff-matches'] });
  });

  it('does not invalidate anything for an empty batch', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    await batchInvalidateQueries(queryClient, []);

    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it('iterates over every key in the provided array, once each and in order', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const keys = [
      'seasons',
      'matches',
      'teams',
      'rankings',
      'careerRankings',
      'bracket-data',
      'playoff-matches',
    ];

    await batchInvalidateQueries(queryClient, keys);

    expect(invalidateSpy).toHaveBeenCalledTimes(keys.length);
    keys.forEach((key, index) => {
      expect(invalidateSpy).toHaveBeenNthCalledWith(index + 1, { queryKey: [key] });
    });
  });
});
