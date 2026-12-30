import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The score form's code downloads on first open. Here the first download fails
// (a dropped signal on league night) and the second one works.
const formCode = vi.hoisted(() => ({ fails: true, downloads: 0 }));

vi.mock('../ScoreSubmissionModal', () => {
  formCode.downloads += 1;
  if (formCode.fails) {
    throw new TypeError(
      'Failed to fetch dynamically imported module: /assets/ScoreSubmissionModal.js'
    );
  }
  return {
    ScoreSubmissionModal: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
      open ? (
        <div role="dialog">
          Score form <button onClick={onClose}>Done</button>
        </div>
      ) : null,
  };
});

vi.mock('@/hooks/usePendingScoresMatches', () => ({
  usePendingScoresMatches: () => ({
    isLoading: false,
    matches: [
      {
        id: 'match-1',
        team1_id: 'team-alpha-id',
        team2_id: 'team-beta-id',
        team1_name: 'Team Alpha',
        team2_name: 'Team Beta',
        team1_logo: null,
        team2_logo: null,
        date: '2025-01-04T23:30:00Z',
        location: 'Court 1',
      },
    ],
  }),
}));

const liveProgress = vi.hoisted(() => ({ byId: new Map<string, unknown>() }));

vi.mock('@/hooks/live-scoring/useLiveProgress', () => ({
  useLiveProgressCheck: (ids: string[]) => ({
    liveProgress: liveProgress.byId,
    failedCheck: null,
    checkedIds: new Set(ids),
    isKnown: true,
  }),
}));

vi.mock('@/hooks/useReportsInReview', () => ({
  useReportsInReview: () => new Set<string>(),
}));

import PendingScoresCard from '../PendingScoresCard';
import { ScoreReportForms } from '../ScoreReportForms';

describe('PendingScoresCard when the score form does not download', () => {
  beforeEach(() => {
    // React logs the error the form's boundary catches. That failure is the point.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Runs first: the form code stays missing until the next test lets it load.
  it('closes the notice on Close and leaves the card as it was', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ScoreReportForms>
          <PendingScoresCard />
        </ScoreReportForms>
      </QueryClientProvider>
    );

    await user.click(screen.getByRole('button', { name: /^Report score, / }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The score form didn’t load.Check your connection and try again.'
    );

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Report score, / })).toBeInTheDocument();
  });

  it('keeps the card on screen, says so, and opens the form on Try again', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ScoreReportForms>
          <PendingScoresCard />
        </ScoreReportForms>
      </QueryClientProvider>
    );

    await user.click(screen.getByRole('button', { name: /^Report score, / }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The score form didn’t load.Check your connection and try again.'
    );
    // The rest of Home is not replaced by the page-wide download screen.
    expect(screen.getByText('Team Alpha')).toBeInTheDocument();
    expect(screen.queryByText('This page did not download')).not.toBeInTheDocument();

    formCode.fails = false;
    await user.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByRole('dialog')).toHaveTextContent('Score form');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(formCode.downloads).toBeGreaterThanOrEqual(2);
  });

  it('leaves focus where the reader put it when the form closes', async () => {
    formCode.fails = false;
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <input aria-label="Elsewhere" />
        <ScoreReportForms>
          <PendingScoresCard />
        </ScoreReportForms>
      </QueryClientProvider>
    );

    await user.click(screen.getByRole('button', { name: /^Report score, / }));
    const done = await screen.findByRole('button', { name: 'Done' });
    const elsewhere = screen.getByRole('textbox', { name: 'Elsewhere' });
    elsewhere.focus();
    // fireEvent, not user.click: a real click would move focus to the button.
    fireEvent.click(done);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(elsewhere).toHaveFocus();
  });
});
