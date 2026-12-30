import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { supabase } from '../../../../tests/__mocks__/supabase';

const mockCreateScoreSubmission = vi.fn();
const mockFetchPendingScoresMatches = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase,
}));

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
const mockFetchOwnPendingReportMatchIds = vi.fn();

vi.mock('@/contexts/auth-context', () => ({ useAuth: () => auth }));

vi.mock('@/services/liveScoring/LiveScoredMatchesService', () => ({
  LiveScoredMatchesService: {
    fetchLiveProgress: () => Promise.resolve(new Map()),
    fetchMatchToReport: () =>
      Promise.resolve({
        match: { team1_id: 'team-alpha-id', team2_id: 'team-beta-id', iscompleted: false },
        isDecided: false,
      }),
  },
}));
vi.mock('@/services/matches/MatchReadService', () => ({
  fetchOwnPendingReportMatchIds: (...args: unknown[]) => mockFetchOwnPendingReportMatchIds(...args),
  fetchPendingScoresMatches: (...args: unknown[]) => mockFetchPendingScoresMatches(...args),
}));

vi.mock('@/services/matches/MatchWriteService', () => ({
  createScoreSubmission: (...args: unknown[]) => mockCreateScoreSubmission(...args),
}));

// The hook raises its toasts through the module-level toast and removeToast
// (scoreReportStatus). toast hands back an id, as the real one does.
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: vi.fn() }),
  toast: vi.fn(() => ({ id: 'toast-id' })),
  removeToast: vi.fn(),
}));

import { __resetScoreReportStatusForTests } from '@/hooks/scoreReportStatus';
import { DatabaseError, ValidationError } from '@/types/errors';

import PendingScoresCard from '../PendingScoresCard';
import { ScoreReportForms } from '../ScoreReportForms';

const pendingMatch = {
  id: 'match-1',
  team1_id: 'team-alpha-id',
  team2_id: 'team-beta-id',
  team1_name: 'Team Alpha',
  team2_name: 'Team Beta',
  team1_logo: null,
  team2_logo: null,
  date: '2025-01-04T23:30:00Z',
  location: 'Court 1',
};

const renderWithQueryClient = (queryClient: QueryClient) =>
  render(
    <QueryClientProvider client={queryClient}>
      <ScoreReportForms>
        <PendingScoresCard />
      </ScoreReportForms>
    </QueryClientProvider>
  );

/** The button, once live scoring has answered: until then its place is held, dead. */
const enabledButton = async (name: string | RegExp) => {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
};

describe('PendingScoresCard score submission integration', () => {
  beforeAll(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    __resetScoreReportStatusForTests();
    auth.user = null;
    mockCreateScoreSubmission.mockResolvedValue(true);
    mockFetchPendingScoresMatches.mockResolvedValue([pendingMatch]);
  });

  it('submits a pending match score report and invalidates the pending scores query', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    let scoreSubmitted = false;
    mockCreateScoreSubmission.mockImplementation(() => {
      scoreSubmitted = true;
      return Promise.resolve(true);
    });
    mockFetchPendingScoresMatches.mockImplementation(() =>
      Promise.resolve(scoreSubmitted ? [] : [pendingMatch])
    );

    queryClient.setQueryData(['matches', 'pending-scores'], [pendingMatch]);

    renderWithQueryClient(queryClient);

    expect(await screen.findByText('Team Alpha')).toBeInTheDocument();

    await user.click(await enabledButton(/^Report score/));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Enter your name'), 'John Doe');
    await user.type(screen.getByPlaceholderText('e.g., Team Alpha'), 'Team Alpha');
    await user.type(
      screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i),
      'Team Alpha beat Team Beta 2-1'
    );

    await user.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => {
      expect(mockCreateScoreSubmission).toHaveBeenCalledWith({
        request_id: expect.any(String),
        match_id: 'match-1',
        submitter_name: 'John Doe',
        submitter_team: 'Team Alpha',
        message: 'Team Alpha beat Team Beta 2-1',
      });
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['matches', 'pending-scores'] });
    });

    await waitFor(() => {
      expect(queryClient.getQueryData(['matches', 'pending-scores'])).toEqual([]);
    });
    expect(screen.queryByText('Team Alpha')).not.toBeInTheDocument();
    expect(screen.getByText('No pending score reports')).toBeInTheDocument();
  });

  // On a phone one long name used to squeeze the other team down to a single
  // letter and an ellipsis. Both sides now share the row and wrap to two lines.
  it('lets both team names share the row and wrap instead of truncating', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockFetchPendingScoresMatches.mockResolvedValue([
      {
        ...pendingMatch,
        team1_name: 'Short Name',
        team2_name: 'A Team With An Extremely Long Name',
      },
    ]);

    renderWithQueryClient(queryClient);

    for (const name of ['Short Name', 'A Team With An Extremely Long Name']) {
      const nameEl = await screen.findByText(name);
      expect(nameEl).toHaveClass('line-clamp-2', 'break-words');
      expect(nameEl).not.toHaveClass('truncate');
      // The box around the logo and name takes an equal share of the row.
      expect(nameEl.parentElement?.parentElement).toHaveClass('flex-1');
    }
  });

  // It used to show one letter ("E" for E2E Alpha), unlike every other team picture.
  it("draws a team's initials when it has no logo", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockFetchPendingScoresMatches.mockResolvedValue([
      { ...pendingMatch, team1_name: 'E2E Alpha', team2_name: 'Offdogs' },
    ]);

    renderWithQueryClient(queryClient);

    expect(await screen.findByText('EA')).toBeInTheDocument();
    expect(screen.getByText('OF')).toBeInTheDocument();
  });

  it('leaves out the matches it is told Your matches already covers, and counts the rest', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockFetchPendingScoresMatches.mockResolvedValue([
      pendingMatch,
      { ...pendingMatch, id: 'match-2', team1_name: 'Team Gamma', team2_name: 'Team Delta' },
    ]);

    render(
      <QueryClientProvider client={queryClient}>
        <ScoreReportForms>
          <PendingScoresCard hiddenMatchIds={new Set(['match-1'])} />
        </ScoreReportForms>
      </QueryClientProvider>
    );

    expect(await screen.findByText('Team Gamma')).toBeInTheDocument();
    expect(screen.queryByText('Team Alpha')).not.toBeInTheDocument();
    expect(await screen.findByText('1 match awaiting score reports')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Report score, / })).toHaveLength(1);
  });

  describe('a match this page has sent a report for', () => {
    const secondMatch = {
      ...pendingMatch,
      id: 'match-2',
      team1_name: 'Team Gamma',
      team2_name: 'Team Delta',
    };

    const renderCard = () =>
      renderWithQueryClient(
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      );

    const sendReport = async (user: ReturnType<typeof userEvent.setup>, button: string) => {
      await user.click(await enabledButton(button));
      await user.type(await screen.findByPlaceholderText('Enter your name'), 'John Doe');
      await user.type(
        screen.getByPlaceholderText(/e\.g\., Team Alpha beat/i),
        'Team Alpha beat Team Beta 2-1'
      );
      await user.click(screen.getByRole('button', { name: /submit report/i }));
    };

    it('says Sent for review, counts apart, and keeps a way to correct it', async () => {
      const user = userEvent.setup();
      mockFetchPendingScoresMatches.mockResolvedValue([pendingMatch, secondMatch]);
      renderCard();
      expect(await screen.findByText('2 matches awaiting score reports')).toBeInTheDocument();
      const button = screen.getByRole('button', { name: 'Report score, Team Alpha vs Team Beta' });

      await sendReport(user, 'Report score, Team Alpha vs Team Beta');

      expect(await screen.findByText('Sent for review')).toBeInTheDocument();
      expect(
        screen.getByText('1 match awaiting score reports · 1 sent for review')
      ).toBeInTheDocument();
      // The same element, renamed: the row did not swap its button.
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(button).toHaveTextContent('Send correction');
      expect(button).toHaveAccessibleName('Send correction, Team Alpha vs Team Beta');
      expect(
        screen.getByRole('button', { name: 'Report score, Team Gamma vs Team Delta' })
      ).toBeInTheDocument();
      expect(screen.queryByText(/approved|confirmed/i)).not.toBeInTheDocument();

      // Corrections stay open, and one that fails leaves the first report waiting.
      mockCreateScoreSubmission.mockRejectedValue(new ValidationError('Too many reports'));
      await sendReport(user, 'Send correction, Team Alpha vs Team Beta');
      await waitFor(() => expect(mockCreateScoreSubmission).toHaveBeenCalledTimes(2));
      expect(screen.getByText('Sent for review')).toBeInTheDocument();
      // A visitor has no reports of their own to read.
      expect(mockFetchOwnPendingReportMatchIds).not.toHaveBeenCalled();
    });

    it('hides the mark of one member from the next reader on the same page, and brings it back', async () => {
      const user = userEvent.setup();
      auth.user = { id: 'user-a' };
      mockFetchOwnPendingReportMatchIds.mockResolvedValue([]);
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      });
      const { rerender } = renderWithQueryClient(queryClient);
      const showAs = (reader: { id: string } | null) => {
        auth.user = reader;
        rerender(
          <QueryClientProvider client={queryClient}>
            <ScoreReportForms>
              <PendingScoresCard />
            </ScoreReportForms>
          </QueryClientProvider>
        );
      };
      await sendReport(user, 'Report score, Team Alpha vs Team Beta');
      expect(await screen.findByText('Sent for review')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

      for (const reader of [null, { id: 'user-b' }]) {
        showAs(reader);
        expect(screen.queryByText('Sent for review')).not.toBeInTheDocument();
        await user.click(
          screen.getByRole('button', { name: 'Report score, Team Alpha vs Team Beta' })
        );
        const dialog = await screen.findByRole('dialog', { name: 'Report Match Score' });
        expect(dialog).not.toHaveTextContent('You already sent a report');
        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      }

      showAs({ id: 'user-a' });
      expect(screen.getByText('Sent for review')).toBeInTheDocument();
    });

    it('marks a report the league still holds from an earlier visit of a signed-in reader', async () => {
      auth.user = { id: 'user-1' };
      mockFetchPendingScoresMatches.mockResolvedValue([pendingMatch, secondMatch]);
      mockFetchOwnPendingReportMatchIds.mockResolvedValue(['match-2']);
      renderCard();

      expect(
        await screen.findByRole('button', { name: 'Send correction, Team Gamma vs Team Delta' })
      ).toBeInTheDocument();
      expect(
        await screen.findByText('1 match awaiting score reports · 1 sent for review')
      ).toBeInTheDocument();
      expect(mockFetchOwnPendingReportMatchIds).toHaveBeenCalledWith('user-1');
    });

    it('gives focus back to the row button when the form is sent, and when it is cancelled', async () => {
      const user = userEvent.setup();
      mockFetchPendingScoresMatches.mockResolvedValue([pendingMatch, secondMatch]);
      renderCard();
      const button = await screen.findByRole('button', {
        name: 'Report score, Team Alpha vs Team Beta',
      });

      await sendReport(user, 'Report score, Team Alpha vs Team Beta');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(button).toHaveFocus());
      expect(button).toHaveTextContent('Send correction');

      const second = screen.getByRole('button', { name: 'Report score, Team Gamma vs Team Delta' });
      await user.click(second);
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(second).toHaveFocus());
    });

    it('never counts "0 matches" when every match was sent', async () => {
      const user = userEvent.setup();
      renderCard();

      await sendReport(user, 'Report score, Team Alpha vs Team Beta');

      expect(await screen.findByText('1 sent for review')).toBeInTheDocument();
      expect(screen.queryByText(/awaiting score reports/)).not.toBeInTheDocument();
    });

    it.each([
      ['unconfirmed', new DatabaseError('Failed to create score submission: Failed to fetch')],
      ['refused', new ValidationError('Match not found')],
    ])('does not mark a report that was %s', async (_kind, error) => {
      const user = userEvent.setup();
      mockCreateScoreSubmission.mockRejectedValue(error);
      renderCard();

      await sendReport(user, 'Report score, Team Alpha vs Team Beta');

      await waitFor(() => expect(mockCreateScoreSubmission).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /submit report/i })).toBeEnabled()
      );
      expect(screen.queryByText('Sent for review')).not.toBeInTheDocument();
      expect(await screen.findByText('1 match awaiting score reports')).toBeInTheDocument();
    });
  });
});
