import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../ScoreSubmissionModal', () => ({
  // Drops focus on <body> when it closes, as the real form does.
  ScoreSubmissionModal: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog">
      Score form
      <button type="button" onClick={onClose}>
        Close form
      </button>
    </div>
  ),
}));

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

describe('PendingScoresCard and a match that live scoring decided', () => {
  const decide = () => {
    liveProgress.byId = new Map([
      ['match-1', { isDecided: true, gameWins: { 'team-alpha-id': 2 } }],
    ]);
  };
  const card = () => (
    <QueryClientProvider client={new QueryClient()}>
      <ScoreReportForms>
        <PendingScoresCard />
      </ScoreReportForms>
    </QueryClientProvider>
  );

  afterEach(() => {
    liveProgress.byId = new Map();
  });

  it('says it waits for confirmation, with no report button and no score', () => {
    decide();
    render(card());

    expect(screen.getByText('1 awaiting confirmation')).toBeInTheDocument();
    expect(screen.getByText('Awaiting confirmation')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Report score, / })).not.toBeInTheDocument();
    // Everyone sees this list.
    expect(screen.queryByText(/2–0/)).not.toBeInTheDocument();
  });

  it('keeps an open report form when the match is decided meanwhile', async () => {
    const { rerender } = render(card());
    await userEvent.click(screen.getByRole('button', { name: /^Report score, / }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Score form');
    decide();
    rerender(card());

    expect(screen.getByRole('dialog')).toHaveTextContent('Score form');

    // The Report button left with the form, so focus goes to its place in the row.
    await userEvent.click(screen.getByRole('button', { name: 'Close form' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Team Alpha vs Team Beta: nothing to report')).toHaveFocus();
  });
});
