import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { __resetEntryMemoryForTests } from '@/hooks/useEntryState';

import TeamDetails from '../TeamDetails';

// Unlike TeamDetails.test.tsx this file keeps the real useTeamMatches: the point
// is what a failed read means to the page, before and after one that worked.
const { TEAM, mockFetchTeamMatchesData, mockFetchLiveProgress } = vi.hoisted(() => ({
  TEAM: {
    id: 't-1',
    name: 'Falcons',
    wins: 1,
    losses: 0,
    players: [],
    power_score: 82,
    win_percentage: 1,
    game_win_percentage: 1,
  },
  mockFetchTeamMatchesData: vi.fn(),
  mockFetchLiveProgress: vi.fn(),
}));

vi.mock('@/services/matches/MatchReadService', () => ({
  fetchTeamMatchesData: mockFetchTeamMatchesData,
}));
vi.mock('@/services/liveScoring/LiveScoredMatchesService', () => ({
  LiveScoredMatchesService: { fetchLiveProgress: mockFetchLiveProgress },
}));
vi.mock('@/hooks/useResolveTeamSlug', () => ({
  useResolveTeamSlug: () => ({ teamId: 't-1', isResolving: false }),
}));
vi.mock('@/hooks/useTeamDetails', () => ({
  useTeamDetails: () => ({ team: TEAM, isLoading: false }),
}));
vi.mock('@/hooks/useTeamRankings', () => ({ useTeamRankings: () => ({ rankings: [] }) }));
vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: () => ({ data: [{ id: 't-1', name: 'Falcons' }] }),
}));
vi.mock('@/hooks/teams/useTeamSeasonResults', () => ({
  useTeamSeasonResults: () => ({ data: [], isLoading: false, error: null }),
}));
vi.mock('@/utils/logger', () => ({ errorLog: vi.fn(), log: vi.fn(), teamLog: vi.fn() }));

vi.mock('@/components/ui/skeleton', () => ({ Skeleton: () => <div>Loading</div> }));
vi.mock('@/components/teams/TeamDetailsStickyNav', () => ({ default: () => null }));
vi.mock('@/components/navigation/PageBreadcrumbs', () => ({ default: () => null }));
vi.mock('@/components/teams/TeamHeader', () => ({ default: () => <h1>Falcons</h1> }));
vi.mock('@/components/teams/TeamPerformanceCards', () => ({ default: () => null }));
vi.mock('@/components/teams/PlayerList', () => ({ default: () => null }));
vi.mock('@/components/teams/TeamPlayerStatsSection', () => ({ default: () => null }));
vi.mock('@/components/ui/CollapsibleSection', () => ({
  CollapsibleSection: ({ title, defaultOpen }: { title: string; defaultOpen?: boolean }) => (
    <section aria-label={title} data-open={defaultOpen ? 'true' : 'false'} />
  ),
}));
vi.mock('@/components/teams/MatchList', () => ({
  default: ({
    matches,
    defaultOpen,
    hasError,
  }: {
    matches: unknown[];
    defaultOpen?: boolean;
    hasError?: boolean;
  }) => (
    <p
      data-testid="match-history"
      data-open={String(Boolean(defaultOpen))}
      data-has-error={String(Boolean(hasError))}
    >
      {matches.length} played
    </p>
  ),
}));

const playedMatch = {
  id: 'm-1',
  team1_id: 't-1',
  team2_id: 't-2',
  date: '2026-10-08T23:30:00.000Z',
  iscompleted: true,
  winner_id: 't-1',
  loser_id: 't-2',
  team1: { id: 't-1', name: 'Falcons' },
  team2: { id: 't-2', name: 'Hawks' },
};

const renderPage = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/teams/falcons']}>
          <Routes>
            <Route path="/teams/:teamId" element={<TeamDetails />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>
  );
  return {
    /** A background refresh, as a return to the tab or a saved score starts one. */
    refresh: () =>
      act(async () => {
        await queryClient.refetchQueries({ queryKey: ['team-matches', 't-1'] });
      }),
    liveReadStatus: (matchIds: string[]) =>
      queryClient.getQueryState(['live-progress', matchIds])?.status,
    readStatus: () => queryClient.getQueryState(['team-matches', 't-1'])?.status,
  };
};

const history = () => screen.findByTestId('match-history');
const career = () => screen.getByRole('region', { name: 'Career & Achievements' });

describe('TeamDetails, when reading the matches fails', () => {
  beforeEach(() => {
    __resetEntryMemoryForTests();
    mockFetchTeamMatchesData.mockReset();
  });

  it('says so on a failed first load, and Retry loads them', async () => {
    mockFetchTeamMatchesData.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Matches could not be loaded');
    expect(await history()).toHaveAttribute('data-has-error', 'true');
    expect(await history()).toHaveAttribute('data-open', 'true');
    expect(career()).toHaveAttribute('data-open', 'false');

    mockFetchTeamMatchesData.mockResolvedValueOnce([playedMatch]);
    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => expect(screen.getByText('1 played')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await history()).toHaveAttribute('data-has-error', 'false');
  });

  it.each([
    { name: 'matches', rows: [playedMatch], text: '1 played', matchesOpen: 'true' },
    { name: 'an empty answer', rows: [], text: '0 played', matchesOpen: 'false' },
  ])(
    'keeps $name through a failed refresh and the good one after it',
    async ({ rows, text, matchesOpen }) => {
      mockFetchTeamMatchesData.mockResolvedValueOnce(rows);
      const { refresh, readStatus } = renderPage();

      const expectKept = async () => {
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(await history()).toHaveTextContent(text);
        expect(await history()).toHaveAttribute('data-has-error', 'false');
        expect(await history()).toHaveAttribute('data-open', matchesOpen);
        expect(career()).toHaveAttribute('data-open', String(matchesOpen === 'false'));
      };
      await history();
      await expectKept();

      mockFetchTeamMatchesData.mockRejectedValueOnce(new Error('offline'));
      await refresh();
      expect(readStatus()).toBe('error');
      await expectKept();

      mockFetchTeamMatchesData.mockResolvedValueOnce(rows);
      await refresh();
      expect(readStatus()).toBe('success');
      await expectKept();
    }
  );
});

// The real useLiveProgress, so a failed live read is a real failed query.
describe('TeamDetails, the next match and the live read', () => {
  const openMatch = (id: string, date: string, opponent: string) => ({
    ...playedMatch,
    id,
    date,
    iscompleted: false,
    winner_id: null,
    loser_id: null,
    team2: { id: 't-2', name: opponent },
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-15T23:45:00.000Z')); // Thu 15 Oct, 7:45 PM EDT
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mockFetchTeamMatchesData.mockReset();
    mockFetchTeamMatchesData.mockResolvedValue([
      openMatch('m-early', '2026-10-15T23:00:00.000Z', 'Hawks'),
      openMatch('m-late', '2026-10-16T00:30:00.000Z', 'Crows'),
    ]);
    mockFetchLiveProgress.mockReset();
  });

  const strip = () => screen.findByRole('region', { name: 'Next match' });

  it('moves on from a match that live scoring decided', async () => {
    mockFetchLiveProgress.mockResolvedValue(
      new Map([['m-early', { isDecided: true, gameWins: { 't-1': 2 } }]])
    );
    renderPage();

    await waitFor(async () => expect(await strip()).toHaveTextContent('vs Crows'));
    expect(mockFetchLiveProgress).toHaveBeenCalledWith(['m-early', 'm-late']);
  });

  it('says the next match is not confirmed when the live read fails, until a new try works', async () => {
    mockFetchLiveProgress.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const { liveReadStatus } = renderPage();

    await waitFor(() => expect(liveReadStatus(['m-early', 'm-late'])).toBe('error'));
    expect(await strip()).toHaveTextContent('not confirmed');
    expect(await strip()).toHaveTextContent('vs Hawks');
    expect(await strip()).toHaveTextContent('This match may already be over.');

    mockFetchLiveProgress.mockResolvedValue(
      new Map([['m-early', { isDecided: true, gameWins: { 't-1': 2 } }]])
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(async () => expect(await strip()).toHaveTextContent('vs Crows'));
    expect(await strip()).not.toHaveTextContent('not confirmed');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('gives no warning for a match on a night still to come', async () => {
    vi.setSystemTime(new Date('2026-10-14T23:45:00.000Z'));
    mockFetchLiveProgress.mockRejectedValue(new Error('offline'));
    renderPage();

    expect(await strip()).toHaveTextContent('vs Hawks');
    expect(await strip()).not.toHaveTextContent('not confirmed');
  });
});
