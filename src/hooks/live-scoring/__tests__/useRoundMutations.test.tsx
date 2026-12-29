import { onlineManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DuplicateRoundError } from '@/types/errors';

const mockInsertRound = vi.fn();
const mockDeleteLastRound = vi.fn();
const mockToast = vi.hoisted(() => vi.fn());

vi.mock('@/services/liveScoring/RoundService', () => ({
  RoundService: {
    insertRound: (...args: unknown[]) => mockInsertRound(...args),
    deleteLastRound: (...args: unknown[]) => mockDeleteLastRound(...args),
  },
}));

vi.mock('@/hooks/useToast', () => ({
  toast: mockToast,
  useToast: () => ({ toast: mockToast }),
}));

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

import type { LiveMatchBundle } from '@/services/liveScoring/LiveMatchService';

import { liveScoringKeys } from '../liveScoringKeys';
import type { SubmitRoundInput } from '../useRoundMutations';
import { useRoundMutations } from '../useRoundMutations';

const queryKey = liveScoringKeys.liveMatch('match-1');

const seedBundle = (): LiveMatchBundle =>
  ({
    match: { id: 'match-1', team1_id: 'team-1', team2_id: 'team-2' },
    games: [],
    rounds: [],
    gamePlayers: [],
  }) as unknown as LiveMatchBundle;

/** A save that never settles, standing in for one still waiting to be sent. */
const neverSettles = () => new Promise<never>(() => undefined);

const submitInput = (overrides: Partial<SubmitRoundInput> = {}): SubmitRoundInput => ({
  gameId: 'game-1',
  roundNumber: 1,
  team1Score: 8,
  team2Score: 5,
  team1ThrowerId: 'p1',
  team2ThrowerId: 'p3',
  team1Bags: { bagsIn: 2, bagsOn: 2, bagsOff: 0 },
  team2Bags: { bagsIn: 1, bagsOn: 2, bagsOff: 1 },
  ...overrides,
});

let queryClient: QueryClient;

const createWrapper = () => {
  // gcTime must be non-zero: the seeded bundle has no active observer in these
  // tests and would be garbage-collected before assertions run.
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  queryClient.setQueryData(queryKey, seedBundle());
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('submitRound', () => {
  it('passes the authed user and match id to the service', async () => {
    mockInsertRound.mockResolvedValue({ id: 'round-1' });

    const { result } = renderHook(() => useRoundMutations('match-1', true), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.submitRound.mutateAsync(submitInput());
    });

    expect(mockInsertRound).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId: 'match-1',
        gameId: 'game-1',
        roundNumber: 1,
        enteredByUserId: 'user-1',
      })
    );
  });

  it('optimistically appends the round with computed cancellation values', async () => {
    // Definite-assignment: the Promise executor runs synchronously.
    let resolveInsert!: (v: unknown) => void;
    mockInsertRound.mockReturnValue(new Promise((resolve) => (resolveInsert = resolve)));

    const { result } = renderHook(() => useRoundMutations('match-1', true), {
      wrapper: createWrapper(),
    });

    act(() => {
      result.current.submitRound.mutate(submitInput());
    });

    await waitFor(() => {
      const cached = queryClient.getQueryData<LiveMatchBundle>(queryKey);
      expect(cached?.rounds).toHaveLength(1);
      expect(cached?.rounds[0]).toMatchObject({
        round_number: 1,
        net_points: 3,
        winner_team: 1,
        entered_by_user_id: 'user-1',
      });
    });

    resolveInsert({ id: 'round-1' });
  });

  it('rolls back the optimistic round and toasts on failure', async () => {
    mockInsertRound.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useRoundMutations('match-1', true), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.submitRound.mutateAsync(submitInput()).catch(() => undefined);
    });

    expect(queryClient.getQueryData<LiveMatchBundle>(queryKey)?.rounds).toHaveLength(0);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not save round', variant: 'destructive' })
    );
  });

  it('treats a duplicate round as an informational conflict, not an error toast', async () => {
    mockInsertRound.mockRejectedValue(new DuplicateRoundError('game-1', 1));

    const { result } = renderHook(() => useRoundMutations('match-1', true), {
      wrapper: createWrapper(),
    });

    await act(async () => {
      await result.current.submitRound.mutateAsync(submitInput()).catch(() => undefined);
    });

    // Plain words that are also true when this phone's own reply was lost.
    expect(mockToast).toHaveBeenCalledWith({
      title: 'This round was already saved.',
      description: 'Check the scoreboard.',
    });
    const destructiveCalls = mockToast.mock.calls.filter(
      ([arg]) => (arg as { variant?: string }).variant === 'destructive'
    );
    expect(destructiveCalls).toHaveLength(0);
  });
});

describe('undoLastRound', () => {
  const target = { gameId: 'game-1', roundNumber: 3, roundId: 'r3', team1Score: 8, team2Score: 5 };
  const round = (id: string, round_number: number) =>
    ({
      id,
      game_id: 'game-1',
      round_number,
      team1_score: 8,
      team2_score: 5,
    }) as LiveMatchBundle['rounds'][number];
  const setup = (rounds = [round('r2', 2), round('r3', 3)]) => {
    const wrapper = createWrapper();
    queryClient.setQueryData(queryKey, { ...seedBundle(), rounds });
    return renderHook(() => useRoundMutations('match-1', true), { wrapper }).result;
  };
  const cached = () => queryClient.getQueryData<LiveMatchBundle>(queryKey)?.rounds;

  it('deletes only the confirmed round and keeps the prior round', async () => {
    const result = setup();
    mockDeleteLastRound.mockResolvedValue(true);
    await act(async () => {
      await result.current.undoLastRound.mutateAsync(target);
    });
    expect(mockDeleteLastRound).toHaveBeenCalledExactlyOnceWith(target, expect.any(AbortSignal));
    expect(cached()).toEqual([round('r2', 2)]);
  });

  it.each([
    ['a replacement at the same number', [round('other', 3)]],
    ['a fourth round', [round('r3', 3), round('r4', 4)]],
    ['a concurrent Undo', [round('r2', 2)]],
    ['a changed score', [{ ...round('r3', 3), team2_score: 4 }]],
    ['another game', [{ ...round('r3', 3), game_id: 'other' }]],
  ] as const)('stops before the service when the cache has %s', async (_reason, rows) => {
    const result = setup([...rows]);
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await act(async () => {
      await expect(result.current.undoLastRound.mutateAsync(target)).rejects.toThrow(/last round/);
    });
    expect(mockDeleteLastRound).not.toHaveBeenCalled();
    expect(cached()).toEqual(rows);
    expect(invalidate).toHaveBeenCalledWith({ queryKey });
  });

  it('treats a zero-row response as stale and preserves a newer snapshot while refreshing', async () => {
    const result = setup();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    mockDeleteLastRound.mockImplementationOnce(async () => {
      expect(cached()).toEqual([round('r2', 2)]);
      queryClient.setQueryData(queryKey, { ...seedBundle(), rounds: [round('other', 3)] });
      return false;
    });
    await act(async () => {
      await expect(result.current.undoLastRound.mutateAsync(target)).rejects.toThrow(/last round/);
    });
    expect(cached()).toEqual([round('other', 3)]);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: expect.stringMatching(/last round/) })
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey });
  });

  it('rolls back and explains a failed Undo', async () => {
    const result = setup();
    mockDeleteLastRound.mockRejectedValueOnce(new Error('nope'));
    await act(async () => {
      await expect(result.current.undoLastRound.mutateAsync(target)).rejects.toThrow('nope');
    });
    expect(cached()).toEqual([round('r2', 2), round('r3', 3)]);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not undo round', variant: 'destructive' })
    );
  });

  it.each(['connection', 'access'])(
    'cancels the pending lookup across a brief loss of %s',
    async (loss) => {
      const wrapper = createWrapper();
      queryClient.setQueryData(queryKey, { ...seedBundle(), rounds: [round('r3', 3)] });
      const { result, rerender } = renderHook(
        (canScore: boolean) => useRoundMutations('match-1', canScore),
        { wrapper, initialProps: true }
      );
      let complete!: () => void;
      const lookup = new Promise<void>((resolve) => {
        complete = resolve;
      });
      mockDeleteLastRound.mockImplementationOnce(async (_input, signal: AbortSignal) => {
        await lookup;
        return !signal.aborted;
      });
      act(() => result.current.undoLastRound.mutate(target));
      await waitFor(() => expect(mockDeleteLastRound).toHaveBeenCalledTimes(1));
      if (loss === 'connection') {
        act(() => {
          onlineManager.setOnline(false);
          onlineManager.setOnline(true);
        });
      } else {
        rerender(false);
        rerender(true);
      }
      complete();
      await waitFor(() => expect(result.current.undoLastRound.isError).toBe(true));
      expect(cached()).toEqual([round('r3', 3)]);
      expect(mockDeleteLastRound).toHaveBeenCalledTimes(1);
    }
  );

  it('fails immediately without a signal and never sends a delayed Undo', async () => {
    onlineManager.setOnline(false);
    const result = setup();
    await act(async () => {
      await expect(result.current.undoLastRound.mutateAsync(target)).rejects.toThrow(/Reconnect/);
    });
    expect(result.current.undoLastRound.isPaused).toBe(false);
    expect(cached()).toHaveLength(2);
    expect(mockDeleteLastRound).not.toHaveBeenCalled();
    await act(async () => {
      onlineManager.setOnline(true);
      await queryClient.resumePausedMutations();
    });
    expect(mockDeleteLastRound).not.toHaveBeenCalled();
  });
});

describe('submitRound with no signal', () => {
  it('parks the round instead of failing it', async () => {
    onlineManager.setOnline(false);
    const { result } = renderHook(() => useRoundMutations('match-1', true), {
      wrapper: createWrapper(),
    });

    act(() => result.current.submitRound.mutate(submitInput()));

    await waitFor(() => expect(result.current.submitRound.isPaused).toBe(true));
    expect(mockInsertRound).not.toHaveBeenCalled();
    // A parked round is not a failure, so the scorer must not be told it is one.
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('still shows the round in the log while it waits', async () => {
    onlineManager.setOnline(false);
    const { result } = renderHook(() => useRoundMutations('match-1', true), {
      wrapper: createWrapper(),
    });

    act(() => result.current.submitRound.mutate(submitInput()));

    await waitFor(() => {
      const bundle = queryClient.getQueryData<LiveMatchBundle>(queryKey);
      expect(bundle?.rounds).toHaveLength(1);
    });
    const bundle = queryClient.getQueryData<LiveMatchBundle>(queryKey);
    expect(bundle?.rounds[0].id).toBe('optimistic-game-1-1');
  });

  it('sends it by itself when the connection returns, with nothing pressed', async () => {
    onlineManager.setOnline(false);
    mockInsertRound.mockResolvedValue({ id: 'round-1' });
    const { result } = renderHook(() => useRoundMutations('match-1', true), {
      wrapper: createWrapper(),
    });

    act(() => result.current.submitRound.mutate(submitInput()));
    await waitFor(() => expect(result.current.submitRound.isPaused).toBe(true));

    act(() => onlineManager.setOnline(true));

    await waitFor(() => expect(mockInsertRound).toHaveBeenCalledTimes(1));
    expect(mockInsertRound).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'game-1', roundNumber: 1, enteredByUserId: 'user-1' })
    );
  });

  /**
   * The hook plus a live reader of the same query, so an invalidate really does
   * refetch. Without an observer the query is inactive and nothing would be
   * fetched, which is the whole of the second case below.
   */
  const renderWithLiveReader = (serverRounds: () => LiveMatchBundle['rounds']) => {
    const wrapper = createWrapper();
    return renderHook(
      () => ({
        live: useQuery({
          queryKey,
          queryFn: () => Promise.resolve({ ...seedBundle(), rounds: serverRounds() }),
        }),
        rounds: useRoundMutations('match-1', true),
      }),
      { wrapper }
    );
  };

  const heldRound = (roundNumber: number) =>
    queryClient
      .getQueryData<LiveMatchBundle>(queryKey)
      ?.rounds.find((round) => round.round_number === roundNumber);

  const pendingSaves = () =>
    queryClient
      .getMutationCache()
      .findAll({ mutationKey: liveScoringKeys.submitRound('match-1'), status: 'pending' });

  // Both cases below are the same fault: the handlers were written for one
  // round in flight, and a scorer can now file several while the signal is
  // gone. A round filed into the log has to stay there until its own save
  // settles, or it reads as lost at exactly the moment the scorer is checking.
  it('keeps a held round in the log when an earlier one is refused', async () => {
    const { result } = renderWithLiveReader(() => []);
    await waitFor(() => expect(result.current.live.isSuccess).toBe(true));

    onlineManager.setOnline(false);
    mockInsertRound.mockImplementation((input: { roundNumber: number }) =>
      input.roundNumber === 1 ? Promise.reject(new Error('boom')) : neverSettles()
    );

    act(() => result.current.rounds.submitRound.mutate(submitInput({ roundNumber: 1 })));
    act(() => result.current.rounds.submitRound.mutate(submitInput({ roundNumber: 2 })));
    await waitFor(() => expect(pendingSaves()).toHaveLength(2));

    act(() => onlineManager.setOnline(true));
    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Could not save round' })
      )
    );

    expect(heldRound(1)).toBeUndefined();
    expect(heldRound(2)?.id).toBe('optimistic-game-1-2');
    expect(pendingSaves()).toHaveLength(1);
  });

  it('keeps a held round in the log when an earlier one is saved', async () => {
    const saved: LiveMatchBundle['rounds'] = [];
    const { result } = renderWithLiveReader(() => saved);
    await waitFor(() => expect(result.current.live.isSuccess).toBe(true));

    onlineManager.setOnline(false);
    mockInsertRound.mockImplementation((input: { roundNumber: number }) => {
      if (input.roundNumber !== 1) return neverSettles();
      saved.push({
        id: 'round-1',
        game_id: 'game-1',
        round_number: 1,
      } as LiveMatchBundle['rounds'][number]);
      return Promise.resolve({ id: 'round-1' });
    });

    act(() => result.current.rounds.submitRound.mutate(submitInput({ roundNumber: 1 })));
    act(() => result.current.rounds.submitRound.mutate(submitInput({ roundNumber: 2 })));
    await waitFor(() => expect(pendingSaves()).toHaveLength(2));

    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(mockInsertRound).toHaveBeenCalledTimes(2));

    // The server has no round two yet, so a refetch here would take it out of
    // the log while the notice above still says it is waiting to send.
    await waitFor(() => expect(heldRound(2)?.id).toBe('optimistic-game-1-2'));
    expect(pendingSaves()).toHaveLength(1);
  });

  it('can hold more than one round at a time', async () => {
    onlineManager.setOnline(false);
    const { result } = renderHook(() => useRoundMutations('match-1', true), {
      wrapper: createWrapper(),
    });

    act(() => result.current.submitRound.mutate(submitInput({ roundNumber: 1 })));
    act(() => result.current.submitRound.mutate(submitInput({ roundNumber: 2 })));

    await waitFor(() => {
      const paused = queryClient
        .getMutationCache()
        .findAll({ mutationKey: liveScoringKeys.submitRound('match-1') })
        .filter((mutation) => mutation.state.isPaused);
      expect(paused).toHaveLength(2);
    });
  });
});
