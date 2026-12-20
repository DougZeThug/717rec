import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockFinalizeLiveMatch = vi.fn();
const mockReopenLiveMatch = vi.fn();
const mockToast = vi.hoisted(() => vi.fn());
const mockInvalidateMatchRelatedQueries = vi.hoisted(() => vi.fn());

vi.mock('@/services/liveScoring/FinalizeService', () => ({
  FinalizeService: {
    finalizeLiveMatch: (...args: unknown[]) => mockFinalizeLiveMatch(...args),
    reopenLiveMatch: (...args: unknown[]) => mockReopenLiveMatch(...args),
  },
}));

vi.mock('@/hooks/useToast', () => ({
  toast: mockToast,
  useToast: () => ({ toast: mockToast }),
}));

vi.mock('@/hooks/matches/utils/queryCacheUtils', () => ({
  invalidateMatchRelatedQueries: mockInvalidateMatchRelatedQueries,
}));

import { useFinalizeMatch } from '../useFinalizeMatch';

let queryClient: QueryClient;

let invalidateSpy: ReturnType<typeof vi.spyOn>;

const createWrapper = () => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

/** The dashboard's drift card, which invalidateMatchRelatedQueries does not reach. */
const expectDriftRefreshed = () =>
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin', 'match-result-drift'] });

/**
 * The dashboard's unsaved-live card, which it does not reach either. Saving takes
 * a match off that list and reopening puts one back on it, and the card holds its
 * answer for a minute, so it has to be named here too. Asserted as a literal, so
 * a rename of the exported prefix cannot quietly stop matching the real key.
 */
const expectUnsavedRefreshed = () =>
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin', 'unsaved-live-matches'] });

/** The corrections page's list, which shows " · final" from matches.iscompleted. */
const expectCorrectionsListRefreshed = () =>
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin', 'live-scored-matches'] });

beforeEach(() => {
  vi.clearAllMocks();
  // Reset, not just cleared: a test that holds the refresh open with a
  // one-off answer must not leave it queued for the next test.
  mockInvalidateMatchRelatedQueries.mockReset().mockResolvedValue(null);
});

describe('finalize', () => {
  it('finalizes and refreshes every match-related query', async () => {
    mockFinalizeLiveMatch.mockResolvedValue({
      applied: true,
      winnerId: 'team-2',
      team1GameWins: 1,
      team2GameWins: 2,
    });

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.finalize.mutateAsync();
    });

    expect(mockFinalizeLiveMatch).toHaveBeenCalledWith('match-1');
    expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalledWith(queryClient);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Match result saved' })
    );
    expectDriftRefreshed();
    expectUnsavedRefreshed();
    expectCorrectionsListRefreshed();
  });

  it('reports an already-finalized match as informational, not an error', async () => {
    mockFinalizeLiveMatch.mockResolvedValue({ applied: false, reason: 'already_completed' });

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.finalize.mutateAsync();
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Match already finalized' })
    );
    // Still refreshes so the UI picks up the other writer's result.
    expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalled();
  });

  it('surfaces finalize failures as a destructive toast', async () => {
    mockFinalizeLiveMatch.mockRejectedValue(new Error('Match is not decided yet'));

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.finalize.mutateAsync().catch(() => undefined);
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not finalize match', variant: 'destructive' })
    );
    // It reads the match back first, in case the save landed anyway.
    expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['live-match', 'match-1'] });
  });

  // Gym wifi: the server saves the result, then the reply is lost. The scorer
  // used to see "Could not finalize match" and a Save button for a match that
  // was already in the standings.
  describe('when the reply is lost after the save landed', () => {
    let serverHasResult = false;
    const mockFetchBundle = vi.fn(() =>
      Promise.resolve({
        match: {
          id: 'match-1',
          iscompleted: serverHasResult,
          team1_game_wins: 2,
          team2_game_wins: 1,
        },
        games: [],
        rounds: [],
        gamePlayers: [],
      })
    );

    /** The live page: its match read, and the finalize controls. */
    const useLivePage = () => {
      const liveMatch = useQuery({ queryKey: ['live-match', 'match-1'], queryFn: mockFetchBundle });
      return { liveMatch, ...useFinalizeMatch('match-1') };
    };

    beforeEach(() => {
      serverHasResult = false;
    });

    it('shows the saved result, not a failure, and does not save twice', async () => {
      mockFinalizeLiveMatch.mockImplementation(() => {
        serverHasResult = true;
        return Promise.reject(new TypeError('Failed to fetch'));
      });
      const { result } = renderHook(useLivePage, { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.liveMatch.data?.match.iscompleted).toBe(false));

      await act(async () => {
        await result.current.finalize.mutateAsync().catch(() => undefined);
      });

      await waitFor(() => expect(result.current.liveMatch.data?.match.iscompleted).toBe(true));
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Match result saved' })
      );
      expect(mockToast).not.toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Could not finalize match' })
      );
      expect(mockFinalizeLiveMatch).toHaveBeenCalledTimes(1);
      expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalled();
    });

    it('still reports the failure when the match has no result', async () => {
      mockFinalizeLiveMatch.mockRejectedValue(new TypeError('Failed to fetch'));
      const { result } = renderHook(useLivePage, { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.liveMatch.data).toBeDefined());

      await act(async () => {
        await result.current.finalize.mutateAsync().catch(() => undefined);
      });

      expect(result.current.liveMatch.data?.match.iscompleted).toBe(false);
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Could not finalize match', variant: 'destructive' })
      );
      expect(mockToast).not.toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Match result saved' })
      );
    });

    it('stays busy until the read-back answers, so Save cannot be pressed twice', async () => {
      mockFinalizeLiveMatch.mockImplementation(() => {
        serverHasResult = true;
        return Promise.reject(new TypeError('Failed to fetch'));
      });
      let answerReadBack: () => void = () => undefined;
      const { result } = renderHook(useLivePage, { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.liveMatch.data).toBeDefined());
      mockInvalidateMatchRelatedQueries.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            answerReadBack = resolve;
          })
      );

      act(() => {
        result.current.finalize.mutate();
      });
      await waitFor(() => expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalled());
      expect(result.current.finalize.isPending).toBe(true);

      await act(() => {
        answerReadBack();
        return Promise.resolve();
      });
      await waitFor(() => expect(result.current.finalize.isPending).toBe(false));
    });
  });
});

describe('reopen', () => {
  it('reopens and refreshes standings-related queries', async () => {
    mockReopenLiveMatch.mockResolvedValue(true);

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopen.mutateAsync();
    });

    expect(mockReopenLiveMatch).toHaveBeenCalledWith('match-1');
    expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalledWith(queryClient);
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Match reopened' }));
    expectDriftRefreshed();
    expectUnsavedRefreshed();
    expectCorrectionsListRefreshed();
  });

  // After a save whose reply was lost, the finalize error stays on the hook.
  // Reopening the match must not bring it back under the Save button.
  it('clears an old finalize error', async () => {
    mockFinalizeLiveMatch.mockRejectedValue(new TypeError('Failed to fetch'));
    mockReopenLiveMatch.mockResolvedValue(true);
    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });
    await act(async () => {
      await result.current.finalize.mutateAsync().catch(() => undefined);
    });
    await waitFor(() => expect(result.current.finalize.isError).toBe(true));

    await act(async () => {
      await result.current.reopen.mutateAsync();
    });

    await waitFor(() => expect(result.current.finalize.isError).toBe(false));
  });

  it('handles the idempotent nothing-to-reopen outcome', async () => {
    mockReopenLiveMatch.mockResolvedValue(false);

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopen.mutateAsync();
    });

    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Nothing to reopen' }));
  });

  it('reports a refused reopen without touching the caches', async () => {
    // reopen_live_match is admin-only, so a non-admin gets an exception rather
    // than a false. Nothing moved, so nothing is refreshed.
    mockReopenLiveMatch.mockRejectedValue(new Error('Admin access required'));

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopen.mutateAsync().catch(() => undefined);
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not reopen match', variant: 'destructive' })
    );
    expect(mockInvalidateMatchRelatedQueries).not.toHaveBeenCalled();
  });
});

describe('reopenAndRefinalize', () => {
  it('reverses the old result and saves the new one, with a single toast', async () => {
    mockReopenLiveMatch.mockResolvedValue(true);
    mockFinalizeLiveMatch.mockResolvedValue({
      applied: true,
      winnerId: 'team-1',
      team1GameWins: 2,
      team2GameWins: 1,
    });

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopenAndRefinalize.mutateAsync();
    });

    expect(mockReopenLiveMatch).toHaveBeenCalledWith('match-1');
    expect(mockFinalizeLiveMatch).toHaveBeenCalledWith('match-1');
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Result re-saved',
        description: expect.stringContaining('2–1'),
      })
    );
    expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalledWith(queryClient);
    expectDriftRefreshed();
    expectUnsavedRefreshed();
    expectCorrectionsListRefreshed();
  });

  it('reopens before it saves, so finalize_live_match is not a no-op', async () => {
    const order: string[] = [];
    mockReopenLiveMatch.mockImplementation(() => {
      order.push('reopen');
      return Promise.resolve(true);
    });
    mockFinalizeLiveMatch.mockImplementation(() => {
      order.push('finalize');
      return Promise.resolve({ applied: true, team1GameWins: 2, team2GameWins: 0 });
    });

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopenAndRefinalize.mutateAsync();
    });

    expect(order).toEqual(['reopen', 'finalize']);
  });

  it('says the result was reversed and not restored when the save is refused', async () => {
    mockReopenLiveMatch.mockResolvedValue(true);
    mockFinalizeLiveMatch.mockRejectedValue(
      new Error('Match is not decided yet (game wins: 1 - 1)')
    );

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopenAndRefinalize.mutateAsync().catch(() => undefined);
    });

    const [[toastArg]] = mockToast.mock.calls;
    expect(toastArg).toMatchObject({
      title: 'Could not re-save the result',
      variant: 'destructive',
    });
    expect(toastArg.description).toContain('The old result was reversed');
    expect(toastArg.description).toContain('The match is open now');
    // The records have moved, so the screens must be refreshed even on failure.
    expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalledWith(queryClient);
  });

  it('does not claim success when the save applied nothing', async () => {
    mockReopenLiveMatch.mockResolvedValue(true);
    mockFinalizeLiveMatch.mockResolvedValue({ applied: false, reason: 'already_completed' });

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopenAndRefinalize.mutateAsync();
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Nothing was re-saved', variant: 'destructive' })
    );
  });

  it('leaves the result alone when reopening itself fails', async () => {
    mockReopenLiveMatch.mockRejectedValue(new Error('Admin access required'));

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopenAndRefinalize.mutateAsync().catch(() => undefined);
    });

    expect(mockFinalizeLiveMatch).not.toHaveBeenCalled();
    const [[toastArg]] = mockToast.mock.calls;
    expect(toastArg.title).toBe('Could not re-save the result');
    expect(toastArg.description).not.toContain('The old result was reversed');
  });

  // reopen_live_match answers false when there was nothing to reverse. Saying
  // "the old result was reversed" then sends the admin looking for a standings
  // change that never happened.
  it('does not claim a reversal when reopening reversed nothing', async () => {
    mockReopenLiveMatch.mockResolvedValue(false);
    mockFinalizeLiveMatch.mockRejectedValue(
      new Error('Match is not decided yet (game wins: 1 - 1)')
    );

    const { result } = renderHook(() => useFinalizeMatch('match-1'), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.reopenAndRefinalize.mutateAsync().catch(() => undefined);
    });

    const [[toastArg]] = mockToast.mock.calls;
    expect(toastArg).toMatchObject({
      title: 'Could not re-save the result',
      variant: 'destructive',
    });
    expect(toastArg.description).not.toContain('The old result was reversed');
    expect(toastArg.description).toContain('Nothing was reversed');
    expect(toastArg.description).toContain('The match was already open');
  });
});
