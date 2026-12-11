import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// vi.hoisted keeps these initialised before the hoisted vi.mock factories run.
// Two factories below (MatchWriteService, queryCacheUtils) read their mock fn
// eagerly, so a plain `const mock… = vi.fn()` would hit the temporal dead zone
// when MassScoreEntryTool imports those modules.
const {
  mockDeleteMatchWithStatsReversal,
  mockInvalidateMatchRelatedQueries,
  mockToast,
  mockRemoveMatch,
} = vi.hoisted(() => ({
  mockDeleteMatchWithStatsReversal: vi.fn(),
  mockInvalidateMatchRelatedQueries: vi.fn(),
  mockToast: vi.fn(),
  mockRemoveMatch: vi.fn(),
}));

const baseHookState = {
  matches: [
    {
      id: 'm1',
      team1Id: 't1',
      team2Id: 't2',
      team1: { id: 't1', name: 'Alpha' },
      team2: { id: 't2', name: 'Bravo' },
      team1Score: 2,
      team2Score: 0,
      team1_game_wins: 2,
      team2_game_wins: 0,
      iscompleted: true,
      isEdited: false,
      isValid: true,
      date: '2026-03-05T18:00:00.000Z',
    },
  ],
  loading: false,
  submitting: false,
  failedMatches: [] as string[],
  errorMessages: {} as Record<string, string>,
  brackets: [] as { id: string; title: string }[],
  filters: { date: undefined as Date | undefined, bracketId: undefined as string | undefined },
  handleScoreChange: vi.fn(),
  handleGameWinsChange: vi.fn(),
  handleMarkCompleted: vi.fn(),
  handleSubmitAll: vi.fn(),
  clearErrors: vi.fn(),
  setFilterDate: vi.fn(),
  setBracketFilter: vi.fn(),
  clearFilters: vi.fn(),
  removeMatch: mockRemoveMatch,
};

vi.mock('@/services/matches/MatchWriteService', () => ({
  deleteMatchWithStatsReversal: mockDeleteMatchWithStatsReversal,
}));

vi.mock('@/hooks/matches/utils/queryCacheUtils', () => ({
  invalidateMatchRelatedQueries: mockInvalidateMatchRelatedQueries,
}));

vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ toast: mockToast }) }));

vi.mock('@/components/admin/mass-score-entry/hooks/useScoreEntryData', () => ({
  useScoreEntryData: () => baseHookState,
}));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ isWinterTheme: false }),
  useSeasonalThemeBase: () => ({ theme: 'light' }),
}));

vi.mock('framer-motion', () => {
  const passthrough = new Proxy(
    {},
    {
      get:
        (_t, tag: string) =>
        ({ children, ...rest }: React.PropsWithChildren<Record<string, unknown>>) => {
          const domProps: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(rest)) {
            if (!/^(while|initial|animate|exit|transition|variants|layout)/.test(k))
              domProps[k] = v;
          }
          return React.createElement(tag, domProps, children as React.ReactNode);
        },
    }
  );
  return {
    m: passthrough,
    motion: passthrough,
    AnimatePresence: ({ children }: React.PropsWithChildren) => children,
  };
});

vi.mock('@/components/admin/AdminSectionWrapper', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/admin/mass-score-entry/components/ScoreEntryToolbar', () => ({
  default: () => <div data-testid="toolbar" />,
}));

vi.mock('@/components/admin/mass-score-entry/MatchesTable', () => ({
  default: ({ onDeleteMatch }: { onDeleteMatch: (id: string) => void }) => (
    <button onClick={() => onDeleteMatch('m1')}>delete match</button>
  ),
}));

import MassScoreEntryTool from '../MassScoreEntryTool';

const renderTool = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MassScoreEntryTool />
    </QueryClientProvider>
  );

describe('MassScoreEntryTool delete flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('routes delete through the atomic RPC, removes the row, and invalidates caches', async () => {
    // vi.fn() alone returns undefined, not a promise; this sets the resolved value.
    mockDeleteMatchWithStatsReversal.mockResolvedValue(undefined); // skipcq: JS-W1042
    const user = userEvent.setup();
    renderTool();

    await user.click(screen.getByRole('button', { name: /delete match/i }));
    await user.click(await screen.findByRole('button', { name: /^delete$/i }));

    await waitFor(() =>
      expect(mockDeleteMatchWithStatsReversal).toHaveBeenCalledExactlyOnceWith('m1')
    );
    expect(mockRemoveMatch).toHaveBeenCalledExactlyOnceWith('m1');
    expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Match deleted' }));
    await waitFor(() => expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument());
  });

  it('after a good delete: removes the row, then shows the toast, then refreshes the data', async () => {
    mockDeleteMatchWithStatsReversal.mockImplementation(() => Promise.resolve());
    const user = userEvent.setup();
    renderTool();

    await user.click(screen.getByRole('button', { name: /delete match/i }));
    await user.click(await screen.findByRole('button', { name: /^delete$/i }));

    await waitFor(() => expect(mockInvalidateMatchRelatedQueries).toHaveBeenCalledTimes(1));
    const removeOrder = mockRemoveMatch.mock.invocationCallOrder[0];
    const toastOrder = mockToast.mock.invocationCallOrder[0];
    const invalidateOrder = mockInvalidateMatchRelatedQueries.mock.invocationCallOrder[0];
    expect(removeOrder).toBeLessThan(toastOrder);
    expect(toastOrder).toBeLessThan(invalidateOrder);
  });

  it('closes the dialog and deletes nothing when the admin cancels', async () => {
    const user = userEvent.setup();
    renderTool();

    await user.click(screen.getByRole('button', { name: 'delete match' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument());
    expect(mockDeleteMatchWithStatsReversal).not.toHaveBeenCalled();
    expect(mockRemoveMatch).not.toHaveBeenCalled();
  });

  it('on RPC failure: shows destructive toast, does not remove row or invalidate caches', async () => {
    mockDeleteMatchWithStatsReversal.mockRejectedValue(new Error('rpc boom'));
    const user = userEvent.setup();
    renderTool();

    await user.click(screen.getByRole('button', { name: /delete match/i }));
    await user.click(await screen.findByRole('button', { name: /^delete$/i }));

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Couldn't delete match",
          variant: 'destructive',
        })
      )
    );
    expect(mockRemoveMatch).not.toHaveBeenCalled();
    expect(mockInvalidateMatchRelatedQueries).not.toHaveBeenCalled();

    // The dialog used to close in `finally`, so a failed delete left the admin
    // with only a toast and no prompt to retry from.
    expect(screen.getByText('Are you sure?')).toBeInTheDocument();
  });
});
