import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HeadToHeadData } from '@/services/TeamCareerStatsService';

const { mockFetchBatchHeadToHead } = vi.hoisted(() => ({
  mockFetchBatchHeadToHead: vi.fn(),
}));

vi.mock('@/services/TeamCareerStatsService', () => ({
  fetchBatchHeadToHead: mockFetchBatchHeadToHead,
}));

import { useBatchHeadToHead } from '../useBatchHeadToHead';

const pairs = [{ team1Id: 'team-a', team2Id: 'team-b' }];

const record: HeadToHeadData = {
  team1Wins: 3,
  team2Wins: 1,
  totalMatches: 4,
  team1GameWins: 7,
  team2GameWins: 3,
  isFirstMeeting: false,
};

const recordMap = () => new Map([['team-a-team-b', record]]);

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

const renderBatch = () => renderHook(() => useBatchHeadToHead(pairs), { wrapper: createWrapper() });

// TanStack Query tells a hook about a change on the next setTimeout(0), so a
// value read straight after a refetch can still be the old one.
const flushQueryNotifications = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

describe('useBatchHeadToHead', () => {
  beforeEach(() => {
    mockFetchBatchHeadToHead.mockResolvedValue(recordMap());
  });

  it('returns the record for a pair and reports no error', async () => {
    const { result } = renderBatch();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isError).toBe(false);
    expect(result.current.getHeadToHead('team-a', 'team-b')).toEqual(record);
  });

  it('reports an error when the first read fails, and Retry clears it', async () => {
    mockFetchBatchHeadToHead.mockRejectedValueOnce(new Error('rpc down'));

    const { result } = renderBatch();
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.isLoading).toBe(false);
    // No record to show: the card draws no H2H line, so the group shows the error row.
    expect(result.current.getHeadToHead('team-a', 'team-b')).toBeNull();

    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => expect(result.current.isError).toBe(false));
    expect(result.current.getHeadToHead('team-a', 'team-b')).toEqual(record);
  });

  it('reports no error when a later refresh fails but the old records are kept', async () => {
    const { result } = renderBatch();
    await waitFor(() => expect(result.current.getHeadToHead('team-a', 'team-b')).toEqual(record));

    mockFetchBatchHeadToHead.mockRejectedValueOnce(new Error('rpc down'));
    let refresh: Awaited<ReturnType<typeof result.current.refetch>> | undefined;
    await act(async () => {
      refresh = await result.current.refetch();
    });
    await flushQueryNotifications();

    // The refresh did fail...
    expect(refresh).toMatchObject({ isRefetchError: true, isLoadingError: false });
    // ...but the cards still have the old records, so there is nothing to warn about.
    expect(result.current.isError).toBe(false);
    expect(result.current.getHeadToHead('team-a', 'team-b')).toEqual(record);
  });

  it('reports no error and does not read while the group is closed', () => {
    const { result } = renderHook(() => useBatchHeadToHead(pairs, false), {
      wrapper: createWrapper(),
    });

    expect(mockFetchBatchHeadToHead).not.toHaveBeenCalled();
    expect(result.current.isError).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });
});
