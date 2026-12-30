import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PendingMatch } from '@/hooks/usePendingScoresMatches';

import { useReportGate } from '../useReportGate';

const read = vi.hoisted(() => vi.fn());
vi.mock('@/services/liveScoring/LiveScoredMatchesService', () => ({
  LiveScoredMatchesService: { fetchMatchToReport: read },
}));
vi.mock('@/hooks/useReportsInReview', () => ({ useReportsInReview: () => new Set() }));
const auth = vi.hoisted(() => ({ user: { id: 'u1' } as { id: string } | null }));
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => auth }));
vi.mock('../useCanScoreMatch', () => ({
  useCanScoreMatch: () => ({ canScore: true, isLoading: false }),
}));

const match = { id: 'm1', team1_id: 'a', team2_id: 'b' } as PendingMatch;
const answer = (iscompleted: boolean) => ({
  match: { team1_id: 'a', team2_id: 'b', iscompleted },
  isDecided: false,
});
const open = answer(false);
const decided = answer(true);

const same = () => true;

const openForm = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useReportGate({ match, isCorrection: false, asMember: false }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
};

describe('useReportGate', () => {
  beforeEach(() => {
    read.mockReset();
  });

  it('does not trust a read from before the press that is still out', async () => {
    let answerOpening: (value: unknown) => void = vi.fn();
    read.mockReturnValueOnce(new Promise((resolve) => (answerOpening = resolve)));
    read.mockResolvedValue(decided);
    const { result } = openForm();
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    // The result came in after that first read took its answer.
    let isClear: boolean | undefined;
    await act(async () => {
      const press = result.current.confirm(same);
      answerOpening(open);
      isClear = await press;
    });

    expect(read).toHaveBeenCalledTimes(2);
    expect(isClear).toBe(false);
    await waitFor(() => expect(result.current.block).not.toBeNull());
  });

  it('lets the report go when the second read shows no result', async () => {
    read.mockResolvedValue(open);
    const { result } = openForm();
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    let isClear: boolean | undefined;
    await act(async () => {
      isClear = await result.current.confirm(same);
    });
    expect(isClear).toBe(true);
  });

  describe('a press that waits', () => {
    afterEach(() => {
      auth.user = { id: 'u1' };
      act(() => onlineManager.setOnline(true));
    });
    /** Presses Submit without a signal, and keeps the answer of that press. */
    const pressOffline = async () => {
      read.mockResolvedValue(open);
      const form = openForm();
      await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
      act(() => onlineManager.setOnline(false));
      const answers: boolean[] = [];
      act(() => {
        void form.result.current.confirm(same).then((isClear) => answers.push(isClear));
      });
      expect(form.result.current.phase).toBe('offline');
      return { ...form, answers };
    };
    const reconnect = () =>
      act(async () => {
        onlineManager.setOnline(true);
        await new Promise((resolve) => setTimeout(resolve, 20));
      });

    it('goes on by itself when the signal is back', async () => {
      const { answers } = await pressOffline();
      expect(answers).toEqual([]);
      await reconnect();
      expect(answers).toEqual([true]);
    });

    it.each(['stopped', 'edited'] as const)('never goes after it was %s', async (why) => {
      const { result, answers } = await pressOffline();
      act(() => result.current.stop(why));
      expect(result.current.phase).toBe(why);
      await reconnect();
      expect(answers).toEqual([false]);
      expect(result.current.phase).toBe(why);
    });

    it('never goes after the form is gone, or another reader is signed in', async () => {
      const gone = await pressOffline();
      gone.unmount();
      await reconnect();
      expect(gone.answers).toEqual([false]);

      read.mockClear();
      const signedOut = await pressOffline();
      auth.user = null;
      signedOut.rerender();
      await reconnect();
      expect(signedOut.answers).toEqual([false]);
      expect(signedOut.result.current.phase).toBe('stopped');
    });

    it('waits and reads again when the signal goes during the check', async () => {
      const { result, answers } = await pressOffline();
      let answerLate: (value: unknown) => void = () => undefined;
      // The page's own read on reconnect takes this answer too.
      read.mockReturnValue(new Promise((resolve) => (answerLate = resolve)));
      await reconnect();
      expect(result.current.phase).toBe('checking');
      await act(async () => {
        onlineManager.setOnline(false);
        answerLate(open);
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(result.current.phase).toBe('offline');
      expect(answers).toEqual([]);

      read.mockResolvedValue(decided);
      await reconnect();
      expect(answers).toEqual([false]);
    });

    it('sends nothing when the form holds other text by the end of the check', async () => {
      read.mockResolvedValue(open);
      const { result } = openForm();
      let isClear: boolean | undefined;
      await act(async () => {
        isClear = await result.current.confirm(() => false);
      });
      expect(isClear).toBe(false);
      expect(result.current.phase).toBe('edited');
    });

    it('gives up when no answer comes, and a late answer changes nothing', async () => {
      read.mockResolvedValue(open);
      const { result } = openForm();
      await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
      let answerLate: (value: unknown) => void = () => undefined;
      read.mockReturnValueOnce(new Promise((resolve) => (answerLate = resolve)));
      vi.useFakeTimers();
      try {
        let isClear: boolean | undefined;
        await act(async () => {
          const press = result.current.confirm(same);
          await vi.advanceTimersByTimeAsync(5000);
          isClear = await press;
          answerLate(open);
          await vi.advanceTimersByTimeAsync(10);
        });
        expect(isClear).toBe(false);
        expect(result.current.phase).toBe('unchecked');
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
