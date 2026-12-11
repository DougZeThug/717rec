import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match, Team } from '@/types';

const mockUpdateMatch = vi.fn();
const mockReopenMatchResult = vi.fn();
const mockResubmitMatchResult = vi.fn();

vi.mock('@/services/matches/MatchWriteService', () => ({
  updateMatch: (...args: unknown[]) => mockUpdateMatch(...args),
  reopenMatchResult: (...args: unknown[]) => mockReopenMatchResult(...args),
  resubmitMatchResult: (...args: unknown[]) => mockResubmitMatchResult(...args),
}));

vi.mock('@/hooks/matches/utils/queryCacheUtils', () => ({
  invalidateMatchRelatedQueries: vi.fn(),
}));

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import { useMatchUpdate } from '../useMatchUpdate';

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

const completedMatch: Match = {
  id: 'm1',
  team1Id: 't1',
  team2Id: 't2',
  date: '2026-01-01',
  location: 'Court',
  iscompleted: true,
  team1Score: 2,
  team2Score: 1,
  winnerId: 't1',
  loserId: 't2',
  team1_game_wins: 2,
  team2_game_wins: 1,
} as unknown as Match;

describe('useMatchUpdate — Case 1 regression', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateMatch.mockResolvedValue({
      id: 'm1',
      team1_id: 't1',
      team2_id: 't2',
      date: '2026-01-01',
      location: 'Court',
      iscompleted: false,
      team1_score: null,
      team2_score: null,
      winner_id: null,
      loser_id: null,
      team1_game_wins: 2,
      team2_game_wins: 1,
    });
  });

  it('calls reopenMatchResult when completed → incomplete', async () => {
    const setMatches = vi.fn();

    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [completedMatch],
          setMatches,
          editingMatch: completedMatch,
        }),
      { wrapper }
    );

    const incomplete: Omit<Match, 'id'> = {
      ...completedMatch,
      iscompleted: false,
      winnerId: undefined,
      loserId: undefined,
      team1Score: undefined,
      team2Score: undefined,
    } as unknown as Omit<Match, 'id'>;

    await act(async () => {
      await result.current.handleUpdateMatch(incomplete, [] as Team[]);
    });

    expect(mockReopenMatchResult).toHaveBeenCalledTimes(1);
    expect(mockReopenMatchResult).toHaveBeenCalledWith('m1');

    // The atomic result RPC (Case 2 path) should NOT run when match is now incomplete
    expect(mockResubmitMatchResult).not.toHaveBeenCalled();
  });

  it('skips stat reversal when the previously completed match had no recorded winner/loser', async () => {
    const noWinnerMatch = {
      ...completedMatch,
      winnerId: undefined,
      loserId: undefined,
    } as unknown as Match;

    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [noWinnerMatch],
          setMatches: vi.fn(),
          editingMatch: noWinnerMatch,
        }),
      { wrapper }
    );

    await act(async () => {
      await result.current.handleUpdateMatch(
        { ...noWinnerMatch, iscompleted: false } as unknown as Omit<Match, 'id'>,
        [] as Team[]
      );
    });

    expect(mockReopenMatchResult).not.toHaveBeenCalled();
  });

  it('refuses a completed match with no winner instead of dropping the completion', async () => {
    // No writer here can store this: the result RPCs need a winner and a loser,
    // and the plain update excludes iscompleted by type. It used to write the
    // non-result fields and return success, so the completion vanished quietly.
    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [completedMatch],
          setMatches: vi.fn(),
          editingMatch: completedMatch,
        }),
      { wrapper }
    );

    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.handleUpdateMatch(
        {
          ...completedMatch,
          iscompleted: true,
          team1Score: 15,
          team2Score: 15,
          winnerId: undefined,
          loserId: undefined,
        } as unknown as Omit<Match, 'id'>,
        [] as Team[]
      );
    });

    expect(outcome).toBe(false);
    expect(mockUpdateMatch).not.toHaveBeenCalled();
    expect(mockResubmitMatchResult).not.toHaveBeenCalled();
    expect(mockReopenMatchResult).not.toHaveBeenCalled();
  });
});

describe('useMatchUpdate — Case 2 (completion / winner changes)', () => {
  const incompleteMatch: Match = {
    id: 'm1',
    team1Id: 't1',
    team2Id: 't2',
    date: '2026-01-01',
    location: 'Court',
    iscompleted: false,
  } as unknown as Match;

  const completedDbRow = {
    id: 'm1',
    team1_id: 't1',
    team2_id: 't2',
    date: '2026-01-01',
    location: 'Court',
    iscompleted: true,
    team1_score: 1,
    team2_score: 0,
    winner_id: 't1',
    loser_id: 't2',
    team1_game_wins: 2,
    team2_game_wins: 1,
  };

  const completedMatchData = {
    ...incompleteMatch,
    iscompleted: true,
    team1Score: 1,
    team2Score: 0,
    winnerId: 't1',
    loserId: 't2',
    team1_game_wins: 2,
    team2_game_wins: 1,
  } as unknown as Omit<Match, 'id'>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateMatch.mockResolvedValue(completedDbRow);
    mockResubmitMatchResult.mockResolvedValue({
      applied: true,
      reversed_previous: false,
      previous_winner_id: null,
    });
  });

  it('calls resubmit_match_result RPC when an incomplete match is completed', async () => {
    const setMatches = vi.fn();
    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [incompleteMatch],
          setMatches,
          editingMatch: incompleteMatch,
        }),
      { wrapper }
    );

    let outcome = false;
    await act(async () => {
      outcome = await result.current.handleUpdateMatch(completedMatchData, [] as Team[]);
    });

    expect(outcome).toBe(true);
    // matchId, winnerId, loserId, winner game wins, loser game wins
    expect(mockResubmitMatchResult).toHaveBeenCalledWith('m1', 't1', 't2', 2, 1);
    expect(mockReopenMatchResult).not.toHaveBeenCalled();
    // State updated with the intended winner/loser
    expect(setMatches).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'm1', winnerId: 't1', loserId: 't2', iscompleted: true }),
    ]);
  });

  it('delegates reversal + reapplication to resubmit RPC when the winner changes on a completed match', async () => {
    const previouslyCompleted = {
      ...incompleteMatch,
      iscompleted: true,
      winnerId: 't2',
      loserId: 't1',
      team1_game_wins: 1,
      team2_game_wins: 2,
    } as unknown as Match;

    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [previouslyCompleted],
          setMatches: vi.fn(),
          editingMatch: previouslyCompleted,
        }),
      { wrapper }
    );

    let outcome = false;
    await act(async () => {
      outcome = await result.current.handleUpdateMatch(completedMatchData, [] as Team[]);
    });

    expect(outcome).toBe(true);
    // Reversal + reapplication happen atomically inside the RPC
    expect(mockReopenMatchResult).not.toHaveBeenCalled();
    expect(mockResubmitMatchResult).toHaveBeenCalledWith('m1', 't1', 't2', 2, 1);
  });

  it('does not touch stats when a completed match is edited without winner/score changes', async () => {
    const previouslyCompleted = {
      ...incompleteMatch,
      iscompleted: true,
      winnerId: 't1',
      loserId: 't2',
      team1_game_wins: 2,
      team2_game_wins: 1,
    } as unknown as Match;

    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [previouslyCompleted],
          setMatches: vi.fn(),
          editingMatch: previouslyCompleted,
        }),
      { wrapper }
    );

    let outcome = false;
    await act(async () => {
      // Same winner/loser/game wins — only e.g. location would differ
      outcome = await result.current.handleUpdateMatch(
        { ...completedMatchData, location: 'New Court' } as unknown as Omit<Match, 'id'>,
        [] as Team[]
      );
    });

    expect(outcome).toBe(true);
    expect(mockReopenMatchResult).not.toHaveBeenCalled();
    // No winner/loser/game-wins changes → hook short-circuits before RPC.
    expect(mockResubmitMatchResult).not.toHaveBeenCalled();
  });

  describe('with the real edit-form payload (no game-win keys)', () => {
    const storedMatch = {
      ...incompleteMatch,
      iscompleted: true,
      winnerId: 't1',
      loserId: 't2',
      team1Score: 1,
      team2Score: 0,
      team1_game_wins: 2,
      team2_game_wins: 1,
    } as unknown as Match;

    // buildMatchSubmission never sends team1_game_wins / team2_game_wins.
    const formPayload = (overrides: Partial<Match>) =>
      ({
        team1Id: 't1',
        team2Id: 't2',
        date: '2026-01-01',
        iscompleted: true,
        team1Score: 1,
        team2Score: 0,
        winnerId: 't1',
        loserId: 't2',
        ...overrides,
      }) as unknown as Omit<Match, 'id'>;

    it('does not call the RPC for an edit that keeps the same result', async () => {
      const { result } = renderHook(
        () =>
          useMatchUpdate({
            matches: [storedMatch],
            setMatches: vi.fn(),
            editingMatch: storedMatch,
          }),
        { wrapper }
      );

      let outcome = false;
      await act(async () => {
        outcome = await result.current.handleUpdateMatch(
          formPayload({ date: '2026-01-08' }),
          [] as Team[]
        );
      });

      expect(outcome).toBe(true);
      expect(mockResubmitMatchResult).not.toHaveBeenCalled();
    });

    it('gives the old winner game wins to the new winner, never 0-0, when the winner changes', async () => {
      const { result } = renderHook(
        () =>
          useMatchUpdate({
            matches: [storedMatch],
            setMatches: vi.fn(),
            editingMatch: storedMatch,
          }),
        { wrapper }
      );

      await act(async () => {
        await result.current.handleUpdateMatch(
          formPayload({ winnerId: 't2', loserId: 't1', team1Score: 0, team2Score: 1 }),
          [] as Team[]
        );
      });

      // The winner keeps the winner's count: the old winner had 2, the old loser 1.
      expect(mockResubmitMatchResult).toHaveBeenCalledWith('m1', 't2', 't1', 2, 1);
    });

    it('does not call the RPC for a date-only edit of a legacy match with no stored counts', async () => {
      const legacyMatch = {
        ...storedMatch,
        team1_game_wins: undefined,
        team2_game_wins: undefined,
      } as unknown as Match;
      const { result } = renderHook(
        () =>
          useMatchUpdate({
            matches: [legacyMatch],
            setMatches: vi.fn(),
            editingMatch: legacyMatch,
          }),
        { wrapper }
      );

      await act(async () => {
        await result.current.handleUpdateMatch(formPayload({ date: '2026-01-08' }), [] as Team[]);
      });

      expect(mockResubmitMatchResult).not.toHaveBeenCalled();
    });

    it('does not call the RPC with 0-0 when the team slots swap and the winner stays', async () => {
      const { result } = renderHook(
        () =>
          useMatchUpdate({
            matches: [storedMatch],
            setMatches: vi.fn(),
            editingMatch: storedMatch,
          }),
        { wrapper }
      );

      await act(async () => {
        await result.current.handleUpdateMatch(
          formPayload({ team1Id: 't2', team2Id: 't1', team1Score: 0, team2Score: 1 }),
          [] as Team[]
        );
      });

      expect(mockResubmitMatchResult).not.toHaveBeenCalledWith('m1', 't1', 't2', 0, 0);
    });
  });

  it('returns false when the atomic resubmit RPC throws', async () => {
    mockResubmitMatchResult.mockRejectedValueOnce(new Error('rpc down'));

    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [incompleteMatch],
          setMatches: vi.fn(),
          editingMatch: incompleteMatch,
        }),
      { wrapper }
    );

    let outcome = true;
    await act(async () => {
      outcome = await result.current.handleUpdateMatch(completedMatchData, [] as Team[]);
    });

    expect(outcome).toBe(false);
  });

  it('returns false when the match update itself throws and leaves state untouched', async () => {
    mockUpdateMatch.mockRejectedValue(new Error('update failed'));
    const setMatches = vi.fn();

    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [incompleteMatch],
          setMatches,
          editingMatch: incompleteMatch,
        }),
      { wrapper }
    );

    let outcome = true;
    await act(async () => {
      outcome = await result.current.handleUpdateMatch(completedMatchData, [] as Team[]);
    });

    expect(outcome).toBe(false);
    expect(setMatches).not.toHaveBeenCalled();
    expect(mockResubmitMatchResult).not.toHaveBeenCalled();
    expect(result.current.isUpdating).toBe(false);
  });

  it('returns false without calling the service when no match is being edited', async () => {
    const { result } = renderHook(
      () =>
        useMatchUpdate({
          matches: [incompleteMatch],
          setMatches: vi.fn(),
          editingMatch: undefined,
        }),
      { wrapper }
    );

    let outcome = true;
    await act(async () => {
      outcome = await result.current.handleUpdateMatch(completedMatchData, [] as Team[]);
    });

    expect(outcome).toBe(false);
    expect(mockUpdateMatch).not.toHaveBeenCalled();
  });
});
