import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pending = (id: string, team1_name: string) => ({
  id,
  team1_id: 'team-me',
  team2_id: 'team-x',
  team1_name,
  team2_name: 'Pin Pals',
  team1_logo: null,
  team2_logo: null,
  date: '2025-01-04T23:30:00Z',
  location: 'Court 1',
});
const OWN = pending('m-own', 'Rail Riders');
const OTHER = pending('m-other', 'Bag Ladies');

const mocks = vi.hoisted(() => ({ matches: [] as unknown[], overdueIds: [] as string[] }));

vi.mock('@/hooks/usePendingScoresMatches', () => ({
  usePendingScoresMatches: () => ({
    matches: mocks.matches,
    isLoading: false,
    failedToLoad: false,
    refetch: vi.fn(),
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

vi.mock('@/hooks/useReportsInReview', () => ({ useReportsInReview: () => new Set<string>() }));
vi.mock('@/hooks/useMyNextMatch', () => ({
  useMyNextMatch: () => ({
    isLoading: false,
    isError: false,
    hasTeamMembership: true,
    myTeam: { id: 'team-me', name: 'Rail Riders', logoUrl: null },
    overdueMatches: mocks.overdueIds.map((id) => ({
      match: { id, team1Id: 'team-me', team2Id: 'team-x', iscompleted: false },
    })),
  }),
}));
vi.mock('../ScoreSubmissionModal', () => ({
  ScoreSubmissionModal: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog">
      <textarea aria-label="Score Report" />
      <button onClick={onClose}>Cancel</button>
    </div>
  ),
}));

import { PendingScoresSection } from '../IndexSections';
import { ScoreReportForms } from '../ScoreReportForms';

const OWN_BUTTON = { name: 'Report score, Rail Riders vs Pin Pals' };

describe('PendingScoresSection while a report form is open', () => {
  beforeEach(() => {
    mocks.overdueIds = [];
  });

  const renderSection = () => {
    const client = new QueryClient();
    const tree = () => (
      <QueryClientProvider client={client}>
        <ScoreReportForms>
          <PendingScoresSection />
        </ScoreReportForms>
      </QueryClientProvider>
    );
    const { rerender } = render(tree());
    return () => rerender(tree());
  };

  it.each([
    // The match turns overdue, so Your matches takes it over as a Score owed line.
    ['another list takes it, beside another row', [OWN, OTHER], [OWN, OTHER], ['m-own']],
    ['another list takes it, as the only row', [OWN], [OWN], ['m-own']],
    // An admin scored it.
    ['it is over', [OWN, OTHER], [OTHER], []],
  ])('keeps the typed text when %s', async (_case, before, after, overdueIds) => {
    const user = userEvent.setup();
    mocks.matches = before;
    const redraw = renderSection();
    await user.click(screen.getByRole('button', OWN_BUTTON));
    await user.type(await screen.findByRole('textbox', { name: 'Score Report' }), 'We won 2-1');

    mocks.matches = after;
    mocks.overdueIds = overdueIds;
    redraw();

    expect(screen.getByRole('textbox', { name: 'Score Report' })).toHaveValue('We won 2-1');
    expect(screen.queryByRole('button', OWN_BUTTON)).not.toBeInTheDocument();

    // Its button left, so the focus goes to a note that says what closed.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Rail Riders vs Pin Pals: score report closed')).toHaveFocus();
  });
});
