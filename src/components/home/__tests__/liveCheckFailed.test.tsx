import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

const mocks = vi.hoisted(() => ({
  retry: vi.fn(),
  sent: new Set<string>(),
  failed: true,
}));

vi.mock('@/hooks/live-scoring/useLiveProgress', () => ({
  useLiveProgressCheck: (ids: string[]) => ({
    liveProgress: new Map(),
    failedCheck: mocks.failed ? { retry: mocks.retry, isRetrying: false } : null,
    checkedIds: new Set(mocks.failed ? [] : ids),
    isKnown: !mocks.failed,
  }),
}));
vi.mock('@/hooks/live-scoring/useCanScoreMatch', () => ({
  useCanScoreMatch: () => ({ canScore: true }),
}));
vi.mock('@/hooks/useReportsInReview', () => ({ useReportsInReview: () => mocks.sent }));
vi.mock('@/hooks/usePendingScoresMatches', () => ({
  usePendingScoresMatches: () => ({
    matches: [
      {
        id: 'm-1',
        team1_id: 't-1',
        team2_id: 't-2',
        team1_name: 'Alpha',
        team2_name: 'Beta',
        team1_logo: null,
        team2_logo: null,
        date: '2026-12-11T00:00:00.000Z',
      },
    ],
    isLoading: false,
  }),
}));

import MyMatchesSection from '../MyMatchesSection';
import PendingScoresCard from '../PendingScoresCard';

const screens: [string, React.ReactElement][] = [
  ['Pending Scores', <PendingScoresCard key="card" />],
  [
    'Your matches',
    <MyMatchesSection
      key="section"
      matches={[]}
      myTeam={{ id: 't-1', name: 'Alpha', logoUrl: null }}
      isPreviousMatches={false}
      overdueMatches={[
        {
          match: {
            id: 'm-1',
            team1Id: 't-1',
            team2Id: 't-2',
            date: '2026-12-11T00:00:00.000Z',
            iscompleted: false,
          } as Match,
          opponent: { id: 't-2', name: 'Beta', logoUrl: null },
          weekNumber: 3,
        },
      ]}
    />,
  ],
];

const show = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
const report = () => screen.queryByRole('button', { name: /^Report/ });

// A match that live scoring decided must not be reported a second time, so a
// screen that cannot tell asks for no report.
describe.each(screens)('%s when live scores cannot be read', (_name, ui) => {
  beforeEach(() => {
    mocks.failed = true;
    mocks.sent = new Set();
  });

  it('says so, offers a new try, and asks for no report', async () => {
    show(ui);

    expect(
      screen.getByText('Live scores couldn’t be checked. A match here may already have its score.')
    ).toBeInTheDocument();
    expect(report()).not.toBeInTheDocument();
    expect(screen.queryByText('Score owed')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.retry).toHaveBeenCalledTimes(1);
  });

  it('asks for the report when the scores were read', () => {
    mocks.failed = false;
    show(ui);

    expect(report()).toBeInTheDocument();
    expect(screen.queryByText(/couldn’t be checked/)).not.toBeInTheDocument();
  });

  it('keeps the words and the correction of a report the reader sent', () => {
    mocks.sent = new Set(['m-1']);
    show(ui);

    expect(screen.getAllByText(/Sent for review/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Not checked')).not.toBeInTheDocument();
  });
});
