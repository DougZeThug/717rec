import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LiveProgress } from '@/utils/liveScoring/liveProgress';

const mockFetch = vi.hoisted(() => vi.fn());
vi.mock('@/services/liveScoring/LiveScoredMatchesService', () => ({
  LiveScoredMatchesService: { fetchLiveProgress: mockFetch },
}));

import { useLiveProgressCheck } from '../useLiveProgress';

const decided = new Map([['m-1', { isDecided: true } as LiveProgress]]);

const setup = (ids = ['m-1']) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result, rerender } = renderHook((shown: string[]) => useLiveProgressCheck(shown), {
    initialProps: ids,
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  return { result, rerender, refresh: () => act(() => client.refetchQueries()) };
};

describe('useLiveProgressCheck', () => {
  beforeEach(() => mockFetch.mockReset());

  it('has no failed check while it loads, after an answer, or with nothing to read', async () => {
    mockFetch.mockResolvedValue(decided);
    const { result } = setup();
    expect(result.current.failedCheck).toBeNull();
    expect(result.current).toMatchObject({ isKnown: false, checkedIds: new Set() });
    await waitFor(() => expect(result.current.liveProgress).toBe(decided));
    expect(result.current.failedCheck).toBeNull();
    expect(result.current).toMatchObject({ isKnown: true, checkedIds: new Set(['m-1']) });

    expect(setup([]).result.current.failedCheck).toBeNull();
  });

  it('reports a failed read until a new try works, and keeps saying so while it tries', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    const { result } = setup();
    await waitFor(() => expect(result.current.failedCheck).not.toBeNull());
    expect(result.current.failedCheck?.isRetrying).toBe(false);

    let answer: (value: typeof decided) => void = () => undefined;
    mockFetch.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    act(() => result.current.failedCheck?.retry());
    await waitFor(() => expect(result.current.failedCheck?.isRetrying).toBe(true));

    act(() => answer(decided));
    await waitFor(() => expect(result.current.failedCheck).toBeNull());
    expect(result.current.liveProgress).toBe(decided);
  });

  it('keeps the last answer when a later read fails, and reports the failure', async () => {
    mockFetch.mockResolvedValueOnce(decided);
    const { result, refresh } = setup();
    await waitFor(() => expect(result.current.liveProgress).toBe(decided));

    mockFetch.mockRejectedValueOnce(new Error('offline'));
    await refresh();

    await waitFor(() => expect(result.current.failedCheck).not.toBeNull());
    expect(result.current.liveProgress).toBe(decided);
    expect(result.current.isKnown).toBe(false);
  });

  it('does not know about other matches until they are read', async () => {
    mockFetch.mockResolvedValueOnce(decided);
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.isKnown).toBe(true));

    mockFetch.mockResolvedValueOnce(new Map());
    rerender(['m-1', 'm-2']);
    expect(result.current.isKnown).toBe(false);
    // The match that was read keeps its answer: nothing flickers.
    expect([...result.current.checkedIds]).toEqual(['m-1']);
    await waitFor(() => expect(result.current.isKnown).toBe(true));
  });
});
