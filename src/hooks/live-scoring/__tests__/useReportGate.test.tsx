import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PendingMatch } from '@/hooks/usePendingScoresMatches';

import { useReportGate } from '../useReportGate';

const read = vi.hoisted(() => vi.fn());
vi.mock('@/services/liveScoring/LiveScoredMatchesService', () => ({
  LiveScoredMatchesService: { fetchMatchToReport: read },
}));
vi.mock('@/hooks/useReportsInReview', () => ({ useReportsInReview: () => new Set() }));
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
      const press = result.current.confirm();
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
      isClear = await result.current.confirm();
    });
    expect(isClear).toBe(true);
  });
});
