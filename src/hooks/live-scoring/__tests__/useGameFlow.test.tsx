import { onlineManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockStartGameWithRoster = vi.fn();
const mockCompleteGame = vi.fn();
const mockReopenGame = vi.fn();
const mockToast = vi.hoisted(() => vi.fn());
const mockRemoveToast = vi.hoisted(() => vi.fn());

vi.mock('@/services/liveScoring/LiveMatchService', () => ({
  LiveMatchService: {
    startGameWithRoster: (...args: unknown[]) => mockStartGameWithRoster(...args),
    completeGame: (...args: unknown[]) => mockCompleteGame(...args),
    reopenGame: (...args: unknown[]) => mockReopenGame(...args),
  },
}));

vi.mock('@/hooks/useToast', () => ({
  toast: mockToast,
  removeToast: mockRemoveToast,
  useToast: () => ({ toast: mockToast }),
}));

import { liveScoringKeys } from '../liveScoringKeys';
import { useGameFlow } from '../useGameFlow';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  // Each toast gets its own id, as the real one does.
  let shown = 0;
  mockToast.mockImplementation(() => {
    shown += 1;
    return { id: `toast-${shown}` };
  });
  onlineManager.setOnline(true);
});

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('startGame', () => {
  // One call, not three. The game and both line-ups land together or not at
  // all, so a failed line-up write can no longer leave a live game with one
  // side rostered and the other empty.
  it('starts the game and both line-ups in a single call', async () => {
    mockStartGameWithRoster.mockResolvedValue({ id: 'game-1' });

    const { result } = renderHook(() => useGameFlow('match-1'), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.startGame.mutateAsync({
        gameNumber: 2,
        team1Id: 'team-1',
        team2Id: 'team-2',
        team1PlayerIds: ['p1', 'p2'],
        team2PlayerIds: ['p3'],
      });
    });

    expect(mockStartGameWithRoster).toHaveBeenCalledTimes(1);
    expect(mockStartGameWithRoster).toHaveBeenCalledWith(
      'match-1',
      2,
      'team-1',
      ['p1', 'p2'],
      'team-2',
      ['p3']
    );
  });

  it('toasts on failure', async () => {
    mockStartGameWithRoster.mockRejectedValue(new Error('nope'));

    const { result } = renderHook(() => useGameFlow('match-1'), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.startGame
        .mutateAsync({
          gameNumber: 1,
          team1Id: 'team-1',
          team2Id: 'team-2',
          team1PlayerIds: [],
          team2PlayerIds: [],
        })
        .catch(() => undefined);
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not start game', variant: 'destructive' })
    );
  });
});

describe('startGame when the reply is lost', () => {
  const input = {
    gameNumber: 1,
    team1Id: 'team-1',
    team2Id: 'team-2',
    team1PlayerIds: [],
    team2PlayerIds: [],
  };

  // The live match as the server now has it, read again after the failure.
  const renderWithLiveMatch = (games: Array<{ id: string; game_number: number }>) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return renderHook(
      () => {
        useQuery({
          queryKey: liveScoringKeys.liveMatch('match-1'),
          queryFn: () => Promise.resolve({ match: {}, games, rounds: [], gamePlayers: [] }),
        });
        return useGameFlow('match-1');
      },
      { wrapper }
    );
  };

  it('checks the server and says the game is under way when it was saved', async () => {
    mockStartGameWithRoster.mockRejectedValue(new Error('Failed to fetch'));
    const { result } = renderWithLiveMatch([{ id: 'game-1', game_number: 1 }]);

    await act(async () => {
      await result.current.startGame.mutateAsync(input).catch(() => undefined);
    });

    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Game 1 is under way' })
    );
    expect(mockToast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
  });

  it('still says it failed when the server has no such game', async () => {
    mockStartGameWithRoster.mockRejectedValue(new Error('Failed to fetch'));
    const { result } = renderWithLiveMatch([]);

    await act(async () => {
      await result.current.startGame.mutateAsync(input).catch(() => undefined);
    });

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not start game', variant: 'destructive' })
    );
  });
});

describe('startGame when the check stalls or fails', () => {
  const input = {
    gameNumber: 1,
    team1Id: 'team-1',
    team2Id: 'team-2',
    team1PlayerIds: [],
    team2PlayerIds: [],
  };

  // The first read loads the screen; by default every later read never answers
  // (a retry paused offline, a slow server).
  const renderWithStallingReads = async (
    laterRead: () => Promise<unknown> = () => new Promise(() => undefined)
  ) => {
    let reads = 0;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const view = renderHook(
      () => {
        useQuery({
          queryKey: liveScoringKeys.liveMatch('match-1'),
          queryFn: () =>
            ++reads === 1
              ? Promise.resolve({ match: {}, games: [], rounds: [], gamePlayers: [] })
              : laterRead(),
        });
        return useGameFlow('match-1');
      },
      { wrapper }
    );
    await waitFor(() => expect(reads).toBe(1));
    return { ...view, reads: () => reads };
  };

  // After a failure the screen must not stay on "Starting…": after 5 seconds
  // it says the start could not be confirmed, not that it failed, and the
  // button is free at once to press again.
  it('stops waiting after 5 seconds and says the start is not confirmed', async () => {
    mockStartGameWithRoster.mockRejectedValue(new Error('Failed to fetch'));
    const { result, reads } = await renderWithStallingReads();

    vi.useFakeTimers();
    try {
      act(() => {
        result.current.startGame.mutateAsync(input).catch(() => undefined);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4900);
      });
      expect(reads()).toBe(2);
      expect(mockToast).not.toHaveBeenCalled();

      // Just past 5 seconds: the message and a free button come together.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(200);
      });
      expect(mockToast).toHaveBeenCalledTimes(1);
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'We couldn’t confirm Game 1 started',
          variant: 'destructive',
        })
      );
      expect(result.current.startGame.isPending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  // A check read that fails at once is no answer about the game either.
  it('says the start is not confirmed when the check read fails', async () => {
    mockStartGameWithRoster.mockRejectedValue(new Error('Failed to fetch'));
    const { result } = await renderWithStallingReads(() =>
      Promise.reject(new Error('Failed to fetch'))
    );

    await act(async () => {
      await result.current.startGame.mutateAsync(input).catch(() => undefined);
    });
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'We couldn’t confirm Game 1 started',
        variant: 'destructive',
      })
    );
    expect(result.current.startGame.isPending).toBe(false);
  });

  // Press, the reply is lost, the check cannot reach the server: a warning.
  // Press again and it starts. The warning must come down at once, not sit
  // next to the running game until it times out.
  it('takes the warning down when a second press starts the game', async () => {
    mockStartGameWithRoster
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockResolvedValueOnce({ id: 'game-1' });
    const { result } = await renderWithStallingReads(() =>
      Promise.reject(new Error('Failed to fetch'))
    );

    await act(async () => {
      await result.current.startGame.mutateAsync(input).catch(() => undefined);
    });
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'We couldn’t confirm Game 1 started' })
    );
    expect(mockRemoveToast).not.toHaveBeenCalled();
    const warningId = mockToast.mock.results[0].value.id;

    await act(async () => {
      await result.current.startGame.mutateAsync(input);
    });

    expect(mockRemoveToast).toHaveBeenCalledTimes(1);
    expect(mockRemoveToast).toHaveBeenCalledWith(warningId);
    // A started game shows no toast of its own: the screen moves to scoring.
    expect(mockToast).toHaveBeenCalledTimes(1);
    // Both presses asked for the same game number, so the server's
    // ON CONFLICT (match_id, game_number) keeps one game, not two.
    expect(mockStartGameWithRoster).toHaveBeenCalledTimes(2);
    expect(mockStartGameWithRoster).toHaveBeenNthCalledWith(
      1,
      'match-1',
      1,
      'team-1',
      [],
      'team-2',
      []
    );
    expect(mockStartGameWithRoster).toHaveBeenNthCalledWith(
      2,
      'match-1',
      1,
      'team-1',
      [],
      'team-2',
      []
    );
  });

  // The second press loses its reply too, but this time the check reaches the
  // server and finds the game. "Under way" replaces the warning.
  it('takes the warning down when a later check finds the game', async () => {
    mockStartGameWithRoster.mockRejectedValue(new Error('Failed to fetch'));
    let laterReads = 0;
    const { result } = await renderWithStallingReads(() => {
      laterReads += 1;
      return laterReads === 1
        ? Promise.reject(new Error('Failed to fetch'))
        : Promise.resolve({
            match: {},
            games: [{ id: 'game-1', game_number: 1 }],
            rounds: [],
            gamePlayers: [],
          });
    });

    await act(async () => {
      await result.current.startGame.mutateAsync(input).catch(() => undefined);
    });
    const warningId = mockToast.mock.results[0].value.id;

    await act(async () => {
      await result.current.startGame.mutateAsync(input).catch(() => undefined);
    });

    expect(mockRemoveToast).toHaveBeenCalledWith(warningId);
    expect(mockToast).toHaveBeenCalledTimes(2);
    expect(mockToast).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Game 1 is under way' })
    );
  });

  // The second press reaches the server, which refuses it, and the check finds
  // no game. The refusal replaces the warning: "couldn’t confirm" must not sit
  // beside "Could not start game" for the same game.
  it('takes the warning down when a later press is refused', async () => {
    mockStartGameWithRoster
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockRejectedValueOnce(new Error('Match not found'));
    let laterReads = 0;
    const { result } = await renderWithStallingReads(() => {
      laterReads += 1;
      return laterReads === 1
        ? Promise.reject(new Error('Failed to fetch'))
        : Promise.resolve({ match: {}, games: [], rounds: [], gamePlayers: [] });
    });

    await act(async () => {
      await result.current.startGame.mutateAsync(input).catch(() => undefined);
    });
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'We couldn’t confirm Game 1 started' })
    );
    const warningId = mockToast.mock.results[0].value.id;

    await act(async () => {
      await result.current.startGame.mutateAsync(input).catch(() => undefined);
    });

    expect(mockRemoveToast).toHaveBeenCalledTimes(1);
    expect(mockRemoveToast).toHaveBeenCalledWith(warningId);
    expect(mockToast).toHaveBeenCalledTimes(2);
    expect(mockToast).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Could not start game', variant: 'destructive' })
    );
  });

  // After a success the read that follows can stall too.
  it('ends "Starting…" within 5 seconds when the read after a start stalls', async () => {
    mockStartGameWithRoster.mockResolvedValue({ id: 'game-1' });
    const { result } = await renderWithStallingReads();

    vi.useFakeTimers();
    try {
      act(() => {
        result.current.startGame.mutate(input);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(result.current.startGame.isPending).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(result.current.startGame.isPending).toBe(false);
      expect(mockToast).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('confirmGameComplete', () => {
  it('completes the game with the winner and folded totals', async () => {
    mockCompleteGame.mockResolvedValue(null);

    const { result } = renderHook(() => useGameFlow('match-1'), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.confirmGameComplete.mutateAsync({
        gameId: 'game-1',
        winnerTeamId: 'team-2',
        finalTotals: { team1: 18, team2: 21 },
        seenUpdatedAt: '2026-11-20T01:23:45.123456+00:00',
      });
    });

    expect(mockCompleteGame).toHaveBeenCalledWith(
      'game-1',
      'team-2',
      { team1: 18, team2: 21 },
      '2026-11-20T01:23:45.123456+00:00'
    );
  });

  // A round save is deliberately parked when the signal is gone. This is not:
  // it carries a snapshot of the totals, and a round held at the same moment can
  // still be refused before a parked completion would replay — writing a
  // finished game the recorded rounds do not agree with. It fails now instead.
  it('fails with no signal rather than waiting to be sent', async () => {
    onlineManager.setOnline(false);
    mockCompleteGame.mockRejectedValue(new Error('Failed to fetch'));

    const { result } = renderHook(() => useGameFlow('match-1'), { wrapper: createWrapper() });

    act(() => {
      result.current.confirmGameComplete.mutate({
        gameId: 'game-1',
        winnerTeamId: 'team-2',
        finalTotals: { team1: 18, team2: 21 },
        seenUpdatedAt: '2026-11-20T01:23:45.123456+00:00',
      });
    });

    await waitFor(() => expect(result.current.confirmGameComplete.isError).toBe(true));
    expect(result.current.confirmGameComplete.isPaused).toBe(false);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not complete game', variant: 'destructive' })
    );
  });
});

describe('reopenGame', () => {
  it('reopens the given game', async () => {
    mockReopenGame.mockResolvedValue(null);

    const { result } = renderHook(() => useGameFlow('match-1'), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.reopenGame.mutateAsync('game-2');
    });

    expect(mockReopenGame).toHaveBeenCalledWith('game-2');
  });
});

describe('per-game lineup selection', () => {
  it('starts Game 2 with a different lineup than Game 1', async () => {
    mockStartGameWithRoster
      .mockResolvedValueOnce({ id: 'game-1' })
      .mockResolvedValueOnce({ id: 'game-2' });

    const { result } = renderHook(() => useGameFlow('match-1'), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.startGame.mutateAsync({
        gameNumber: 1,
        team1Id: 'team-1',
        team2Id: 'team-2',
        team1PlayerIds: ['p1', 'p2'],
        team2PlayerIds: ['p3', 'p4'],
      });
    });

    await act(async () => {
      await result.current.startGame.mutateAsync({
        gameNumber: 2,
        team1Id: 'team-1',
        team2Id: 'team-2',
        // 3-player team subs p5 in for p2; opponent keeps same pair.
        team1PlayerIds: ['p1', 'p5'],
        team2PlayerIds: ['p3', 'p4'],
      });
    });

    expect(mockStartGameWithRoster).toHaveBeenNthCalledWith(
      1,
      'match-1',
      1,
      'team-1',
      ['p1', 'p2'],
      'team-2',
      ['p3', 'p4']
    );
    expect(mockStartGameWithRoster).toHaveBeenNthCalledWith(
      2,
      'match-1',
      2,
      'team-1',
      ['p1', 'p5'],
      'team-2',
      ['p3', 'p4']
    );
  });
});
