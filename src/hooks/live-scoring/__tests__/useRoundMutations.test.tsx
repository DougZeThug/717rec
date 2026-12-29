import { onlineManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DuplicateRoundError, StaleRoundError } from '@/types/errors';

const mockInsertRound = vi.fn();
const mockUndoRound = vi.fn();
const mockToast = vi.hoisted(() => vi.fn());

vi.mock('@/services/liveScoring/RoundService', () => ({
  RoundService: {
    insertRound: (...args: unknown[]) => mockInsertRound(...args),
    undoRound: (...args: unknown[]) => mockUndoRound(...args),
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

    const { result } = renderHook(() => useRoundMutations('match-1'), {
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

    const { result } = renderHook(() => useRoundMutations('match-1'), {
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

    const { result } = renderHook(() => useRoundMutations('match-1'), {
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

    const { result } = renderHook(() => useRoundMutations('match-1'), {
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
  const stored = (round_number: number, overrides = {}) =>
    ({
      id: `round-${round_number}`,
      game_id: 'game-1',
      round_number,
      team1_score: 6,
      team2_score: 3,
      ...overrides,
    }) as LiveMatchBundle['rounds'][number];

  /** What the scorer said yes to: round 3 as the dialog showed it. */
  const target = { gameId: 'game-1', gameNumber: 1, round: stored(3) };

  const seedRounds = (rounds: LiveMatchBundle['rounds'], gameStatus = 'in_progress') =>
    queryClient.setQueryData(queryKey, {
      ...seedBundle(),
      games: [{ id: 'game-1', game_number: 1, status: gameStatus }],
      rounds,
    } as LiveMatchBundle);

  const shownIds = () =>
    queryClient.getQueryData<LiveMatchBundle>(queryKey)?.rounds.map(({ id }) => id);

  const setUp = (rounds = [stored(2), stored(3)], gameStatus?: string) => {
    const wrapper = createWrapper();
    seedRounds(rounds, gameStatus);
    return renderHook(() => useRoundMutations('match-1'), { wrapper }).result;
  };

  const undo = (result: ReturnType<typeof setUp>, input = target) =>
    act(async () => {
      await result.current.undoLastRound.mutateAsync(input).catch(() => undefined);
    });

  it('sends the round the scorer saw and takes that row off the screen', async () => {
    mockUndoRound.mockResolvedValue(undefined);
    const result = setUp();
    await undo(result);

    expect(mockUndoRound).toHaveBeenCalledTimes(1);
    expect(mockUndoRound).toHaveBeenCalledWith(target);
    expect(shownIds()).toEqual(['round-2']);
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('takes the round off the screen before the league answers', async () => {
    mockUndoRound.mockReturnValue(neverSettles());
    const result = setUp();
    act(() => result.current.undoLastRound.mutate(target));
    await waitFor(() => expect(shownIds()).toEqual(['round-2']));
  });

  // The last look at the match, at the press itself: nothing goes to the league.
  it.each<[string, LiveMatchBundle['rounds'], string]>([
    [
      'round 4 is saved',
      [stored(3), stored(4)],
      'Round 4 was saved after you asked. Nothing was removed.',
    ],
    [
      'round 3 was entered again',
      [stored(3, { id: 'round-3b' })],
      'Round 3 was entered again. Nothing was removed.',
    ],
    [
      'round 3 has another score',
      [stored(3, { team2_score: 0 })],
      'Round 3 was changed to 6–0. Nothing was removed.',
    ],
    ['round 3 is gone', [stored(2)], 'Round 3 is already removed.'],
  ])('sends nothing when %s', async (_name, rounds, reason) => {
    const result = setUp(rounds);
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    await undo(result);

    expect(mockUndoRound).not.toHaveBeenCalled();
    expect(shownIds()).toEqual(rounds.map(({ id }) => id));
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith({
      title: 'The rounds changed',
      description: `${reason} Check the score. If you still need it, choose Undo again.`,
    });
    expect(spy).toHaveBeenCalledWith({ queryKey });
  });

  it('sends nothing for a game that has ended', async () => {
    const result = setUp([stored(3)], 'completed');
    await undo(result);
    expect(mockUndoRound).not.toHaveBeenCalled();
    expect(shownIds()).toEqual(['round-3']);
  });

  it('sends nothing for a round that is not filed yet', async () => {
    const waiting = stored(3, { id: 'optimistic-game-1-3' });
    const result = setUp([waiting]);
    await undo(result, { ...target, round: waiting });
    expect(mockUndoRound).not.toHaveBeenCalled();
  });

  it('puts the round back and says so when the undo fails', async () => {
    mockUndoRound.mockRejectedValue(new Error('nope'));
    const result = setUp();
    await undo(result);

    expect(shownIds()).toEqual(['round-2', 'round-3']);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not undo round', variant: 'destructive' })
    );
  });

  // A refetch came in while the undo was on its way.
  it.each([
    ['the round itself', stored(3)],
    ['the round that replaced it', stored(3, { id: 'round-3b' })],
  ])('puts nothing back beside %s', async (_name, arrived) => {
    mockUndoRound.mockImplementation(() => {
      seedRounds([stored(2), arrived]);
      return Promise.reject(new Error('nope'));
    });
    const result = setUp();
    await undo(result);
    expect(shownIds()).toEqual(['round-2', arrived.id]);
  });

  it('does not put back a round that another phone removed first', async () => {
    mockUndoRound.mockRejectedValue(new StaleRoundError('Round 3 is already removed.', true));
    const result = setUp();
    await undo(result);
    expect(shownIds()).toEqual(['round-2']);
  });

  it('puts the round back when the league kept it', async () => {
    mockUndoRound.mockRejectedValue(new StaleRoundError('Round 4 was saved.', false));
    const result = setUp();
    await undo(result);
    expect(shownIds()).toEqual(['round-2', 'round-3']);
  });

  // An admin may remove any round, so the database cannot stop this one.
  it('reports a round that came in at the same moment', async () => {
    mockUndoRound.mockImplementation(() => {
      seedRounds([stored(2), stored(4)]);
      return Promise.resolve();
    });
    const result = setUp();
    await undo(result);
    expect(mockToast).toHaveBeenCalledWith({
      title: 'Round 4 came in at the same moment',
      description: 'Round 3 is removed and round 4 is saved. Check the round log.',
      variant: 'destructive',
    });
  });

  // The buttons come back after five seconds. The word about the gap still comes.
  it('reports that gap also when the round log comes back late', async () => {
    let answer = () => undefined as void;
    mockUndoRound.mockResolvedValue(undefined);
    const result = setUp();
    vi.spyOn(queryClient, 'invalidateQueries').mockReturnValue(
      new Promise<void>((resolve) => {
        answer = resolve;
      })
    );
    vi.useFakeTimers();
    try {
      act(() => result.current.undoLastRound.mutate(target));
      await act(() => vi.advanceTimersByTimeAsync(5100));
      expect(result.current.undoLastRound.isPending).toBe(false);
      expect(mockToast).not.toHaveBeenCalled();
      await act(async () => {
        seedRounds([stored(2), stored(4)]);
        answer();
        await vi.advanceTimersByTimeAsync(0);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Round 4 came in at the same moment' })
    );
  });

  // A save held with no signal is recoverable; a delete held and replayed later
  // is not: the match has gone on by the time it lands.
  it('fails instead of waiting for a signal, and sends nothing later', async () => {
    onlineManager.setOnline(false);
    mockUndoRound.mockRejectedValue(new Error('offline'));
    const result = setUp();
    await undo(result);

    expect(result.current.undoLastRound.isPaused).toBe(false);
    expect(mockUndoRound).toHaveBeenCalledTimes(1);
    expect(shownIds()).toEqual(['round-2', 'round-3']);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not undo round', variant: 'destructive' })
    );

    await act(async () => {
      onlineManager.setOnline(true);
      await Promise.resolve();
    });
    expect(mockUndoRound).toHaveBeenCalledTimes(1);
  });

  it('knows the stored id of a round as soon as the save is answered', async () => {
    mockInsertRound.mockResolvedValue(stored(3));
    const result = setUp([stored(2)]);
    await act(async () => {
      await result.current.submitRound.mutateAsync(submitInput({ roundNumber: 3 }));
    });
    expect(shownIds()).toEqual(['round-2', 'round-3']);
  });

  it('keeps a correction that is in the log before the late answer to the save', async () => {
    const corrected = stored(3, { team1_score: 0 });
    mockInsertRound.mockImplementation(() => {
      seedRounds([stored(2), corrected]);
      return Promise.resolve(stored(3));
    });
    const result = setUp([stored(2)]);
    await act(async () => {
      await result.current.submitRound.mutateAsync(submitInput({ roundNumber: 3 }));
    });
    expect(queryClient.getQueryData<LiveMatchBundle>(queryKey)?.rounds).toEqual([
      stored(2),
      corrected,
    ]);
  });
});

describe('submitRound with no signal', () => {
  it('parks the round instead of failing it', async () => {
    onlineManager.setOnline(false);
    const { result } = renderHook(() => useRoundMutations('match-1'), { wrapper: createWrapper() });

    act(() => result.current.submitRound.mutate(submitInput()));

    await waitFor(() => expect(result.current.submitRound.isPaused).toBe(true));
    expect(mockInsertRound).not.toHaveBeenCalled();
    // A parked round is not a failure, so the scorer must not be told it is one.
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('still shows the round in the log while it waits', async () => {
    onlineManager.setOnline(false);
    const { result } = renderHook(() => useRoundMutations('match-1'), { wrapper: createWrapper() });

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
    const { result } = renderHook(() => useRoundMutations('match-1'), { wrapper: createWrapper() });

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
        rounds: useRoundMutations('match-1'),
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

  // The signal drops between the save and the refetch after it. The score
  // buttons are off while the save is not over.
  it('finishes a save when the refetch after it gets no answer', async () => {
    mockInsertRound.mockResolvedValue({ id: 'round-1', game_id: 'game-1', round_number: 1 });
    const { result } = renderHook(() => useRoundMutations('match-1'), { wrapper: createWrapper() });
    vi.spyOn(queryClient, 'invalidateQueries').mockReturnValue(neverSettles());

    vi.useFakeTimers();
    try {
      act(() => result.current.submitRound.mutate(submitInput()));
      await act(() => vi.advanceTimersByTimeAsync(4900));
      expect(pendingSaves()).toHaveLength(1);
      await act(() => vi.advanceTimersByTimeAsync(200));
      expect(pendingSaves()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
    expect(result.current.submitRound.isSuccess).toBe(true);
    // The next round follows the stored one, not the one drawn at the press.
    expect(heldRound(1)?.id).toBe('round-1');
  });

  // The other phone's round is not in this log yet. A next round would take its
  // number, be refused too, and lose its scores.
  it('stays busy after "already saved" until the round log is read', async () => {
    let answer = () => undefined as void;
    mockInsertRound.mockRejectedValue(new DuplicateRoundError('game-1', 1));
    const { result } = renderHook(() => useRoundMutations('match-1'), { wrapper: createWrapper() });
    vi.spyOn(queryClient, 'invalidateQueries').mockReturnValue(
      new Promise<void>((resolve) => {
        answer = resolve;
      })
    );
    vi.useFakeTimers();
    try {
      act(() => result.current.submitRound.mutate(submitInput()));
      await act(() => vi.advanceTimersByTimeAsync(8000));
      expect(pendingSaves()).toHaveLength(1);
      await act(async () => {
        answer();
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(pendingSaves()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('can hold more than one round at a time', async () => {
    onlineManager.setOnline(false);
    const { result } = renderHook(() => useRoundMutations('match-1'), { wrapper: createWrapper() });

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
