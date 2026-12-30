import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

import type { MatchWithOpponent } from '../myMatchesTypes';

// The real line, button, form and hooks. Only the services answer for the league.
const services = vi.hoisted(() => ({
  send: vi.fn(),
  ownPending: vi.fn(),
  pendingScores: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/services/liveScoring/LiveScoredMatchesService', () => ({
  LiveScoredMatchesService: {
    fetchLiveProgress: () => Promise.resolve(new Map()),
    fetchMatchToReport: () =>
      Promise.resolve({
        match: { team1_id: 'team-3', team2_id: 'team-1', iscompleted: false },
        isDecided: false,
      }),
  },
}));
vi.mock('@/services/matches/MatchReadService', () => ({
  fetchPendingScoresMatches: services.pendingScores,
  fetchOwnPendingReportMatchIds: services.ownPending,
}));
vi.mock('@/services/matches/MatchWriteService', () => ({ createScoreSubmission: services.send }));
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/live-scoring/useCanScoreMatch', () => ({
  useCanScoreMatch: () => ({ canScore: true }),
}));
vi.mock('@/hooks/useToast', () => ({
  toast: vi.fn(() => ({ id: 'toast' })),
  removeToast: vi.fn(),
}));

import { __resetScoreReportStatusForTests } from '@/hooks/scoreReportStatus';

import MyMatchesSection from '../MyMatchesSection';
import { ScoreReportForms } from '../ScoreReportForms';

const myTeam = { id: 'team-1', name: 'Three Amigos', logoUrl: null };
// 7 PM on Thu 10 Dec 2026, league time. The member's team is the second one.
const owed: MatchWithOpponent = {
  match: {
    id: 'match-owed',
    team1Id: 'team-3',
    team2Id: 'team-1',
    date: '2026-12-11T00:00:00.000Z',
    iscompleted: false,
  } as Match,
  opponent: { id: 'team-3', name: 'Corn Stars', logoUrl: null },
  weekNumber: 3,
};
const WHICH = 'Three Amigos vs Corn Stars, Thursday, December 10, 2026';

/** A fresh page: a new query cache, and no memory of an earlier report. */
const openHome = () => {
  __resetScoreReportStatusForTests();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ScoreReportForms>
          <MyMatchesSection
            matches={[]}
            myTeam={myTeam}
            isPreviousMatches={false}
            overdueMatches={[owed]}
          />
        </ScoreReportForms>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

const reportButton = () => screen.findByRole('button', { name: `Report final score, ${WHICH}` });
const correctionButton = () => screen.findByRole('button', { name: `Send correction, ${WHICH}` });

describe('a member with an overdue match', () => {
  beforeAll(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    services.send.mockReset().mockResolvedValue(true);
    services.ownPending.mockReset().mockResolvedValue([]);
    services.pendingScores.mockReset().mockResolvedValue([]);
  });

  it('sends the final score from Home, and the line then waits for review, also after a reload', async () => {
    const user = userEvent.setup();
    const { unmount } = openHome();
    expect(screen.getByText(/^Checking score · /)).toBeInTheDocument();
    expect(await screen.findByText(/^Score owed · /)).toBeInTheDocument();

    await user.click(await reportButton());
    const dialog = await screen.findByRole('dialog', { name: 'Report Match Score' });
    // The form keeps the order of the schedule: the member's team is second.
    expect(dialog).toHaveTextContent(/Corn Stars.*Three Amigos.*THU 12\.10\.26 at 7:00 PM/u);
    await user.type(screen.getByPlaceholderText('Enter your name'), 'Sam');
    await user.type(screen.getByPlaceholderText(/^e\.g\., Team Alpha beat/), 'Amigos won 2-1');
    // The league holds the report from now on.
    services.ownPending.mockResolvedValue(['match-owed']);
    await user.click(screen.getByRole('button', { name: 'Submit Report' }));

    await waitFor(() =>
      expect(services.send).toHaveBeenCalledWith(
        expect.objectContaining({ match_id: 'match-owed', message: 'Amigos won 2-1' })
      )
    );
    expect(await screen.findByText(/^Sent for review · /)).toBeInTheDocument();
    expect(screen.queryByText(/^Score owed/)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const correction = await correctionButton();
    await waitFor(() => expect(correction).toHaveFocus());
    // On arrival, when the form opens, and once more for the report.
    await waitFor(() => expect(services.ownPending).toHaveBeenCalledTimes(3));

    unmount();
    openHome();
    expect(await screen.findByText(/^Sent for review · /)).toBeInTheDocument();
  });

  it('owes the score again after a reload when no report waits any more', async () => {
    openHome();

    await waitFor(() => expect(services.ownPending).toHaveBeenCalledWith('user-1'));
    expect(await reportButton()).toBeInTheDocument();
    expect(screen.getByText(/^Score owed · /)).toBeInTheDocument();
  });

  it('opens the form as a correction when a report already waits', async () => {
    services.ownPending.mockResolvedValue(['match-owed']);
    const user = userEvent.setup();
    openHome();

    await user.click(await correctionButton());

    expect(await screen.findByRole('dialog', { name: 'Send a correction' })).toHaveTextContent(
      'You already sent a report for this match. This goes in as a new report. It does not replace the first one.'
    );
  });

  it('shows no mark and no error when the read of the own reports fails', async () => {
    services.ownPending.mockRejectedValue(new Error('Failed to fetch'));
    openHome();

    await waitFor(() => expect(services.ownPending).toHaveBeenCalled());
    expect(await reportButton()).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
