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

  // These pin what the hook does today, so a later change to it is a choice.
  describe("pins today's behaviour", () => {
    const renderWith = (teamPairs: Parameters<typeof useBatchHeadToHead>[0]) =>
      renderHook(() => useBatchHeadToHead(teamPairs), { wrapper: createWrapper() });

    it('does not send a pair with a missing team or the same team twice', async () => {
      const mixed = [
        { team1Id: null, team2Id: 'team-b' },
        { team1Id: 'team-a', team2Id: undefined },
        { team1Id: '', team2Id: 'team-b' },
        { team1Id: 'team-a', team2Id: 'team-a' },
        { team1Id: 'team-a', team2Id: 'team-b' },
      ];
      const { result } = renderWith(mixed);
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      expect(mockFetchBatchHeadToHead).toHaveBeenCalledTimes(1);
      expect(mockFetchBatchHeadToHead).toHaveBeenCalledWith([{ team1: 'team-a', team2: 'team-b' }]);
    });

    it('sends A-B, B-A and an exact repeat once, in first-seen order', async () => {
      const repeats = [
        { team1Id: 'team-a', team2Id: 'team-b' },
        { team1Id: 'team-b', team2Id: 'team-a' },
        { team1Id: 'team-a', team2Id: 'team-b' },
        { team1Id: 'team-a', team2Id: 'team-c' },
      ];
      const { result } = renderWith(repeats);
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      expect(mockFetchBatchHeadToHead).toHaveBeenCalledTimes(1);
      expect(mockFetchBatchHeadToHead).toHaveBeenCalledWith([
        { team1: 'team-a', team2: 'team-b' },
        { team1: 'team-a', team2: 'team-c' },
      ]);
    });

    it('with no valid pairs, does not read, and Retry gives an empty map without a read', async () => {
      const noValid = [
        { team1Id: null, team2Id: 'team-b' },
        { team1Id: 'team-a', team2Id: 'team-a' },
      ];
      const { result } = renderWith(noValid);

      expect(result.current.isLoading).toBe(false);
      expect(result.current.isError).toBe(false);
      expect(mockFetchBatchHeadToHead).not.toHaveBeenCalled();

      // The query is disabled, but refetch() still runs its function.
      let refresh: Awaited<ReturnType<typeof result.current.refetch>> | undefined;
      await act(async () => {
        refresh = await result.current.refetch();
      });

      expect(refresh).toMatchObject({ data: new Map() });
      expect(mockFetchBatchHeadToHead).not.toHaveBeenCalled();
    });

    it('getHeadToHead returns null for a missing team or the same team twice', async () => {
      const { result } = renderBatch();
      await waitFor(() => expect(result.current.getHeadToHead('team-a', 'team-b')).toEqual(record));

      expect(result.current.getHeadToHead(null, 'team-b')).toBeNull();
      expect(result.current.getHeadToHead('team-a', undefined)).toBeNull(); // skipcq: JS-W1042
      expect(result.current.getHeadToHead('', 'team-b')).toBeNull();
      expect(result.current.getHeadToHead('team-a', 'team-a')).toBeNull();
    });

    it('after a good read, a pair with no record reads as a first meeting', async () => {
      const { result } = renderBatch();
      await waitFor(() => expect(result.current.getHeadToHead('team-a', 'team-b')).toEqual(record));

      expect(result.current.getHeadToHead('team-a', 'team-c')).toEqual({
        team1Wins: 0,
        team2Wins: 0,
        totalMatches: 0,
        team1GameWins: 0,
        team2GameWins: 0,
        isFirstMeeting: true,
      });
    });
  });
});
