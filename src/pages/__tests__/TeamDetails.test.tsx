import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { __resetEntryMemoryForTests } from '@/hooks/useEntryState';
import { NotFoundError } from '@/types/errors';

import TeamDetails from '../TeamDetails';

const mockNavigate = vi.fn();
const mockUseResolveTeamSlug = vi.fn();
const mockUseTeamDetails = vi.fn();
const mockUseTeamMatches = vi.fn();
const mockUseTeamRankings = vi.fn();
const mockUseTeamsQuery = vi.fn();
const mockUseTeamSeasonResults = vi.fn();
const mockUseLiveProgressCheck = vi.fn();
const mockStickyNav = vi.fn();
const mockTeamHeader = vi.fn();
const mockAdvancedStatsSection = vi.fn();
const mockSeoHead = vi.fn();

vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/hooks/useResolveTeamSlug', () => ({
  useResolveTeamSlug: (...args: unknown[]) => mockUseResolveTeamSlug(...args),
}));
vi.mock('@/hooks/useTeamDetails', () => ({
  useTeamDetails: (...args: unknown[]) => mockUseTeamDetails(...args),
}));
vi.mock('@/hooks/useTeamMatches', () => ({
  useTeamMatches: (...args: unknown[]) => mockUseTeamMatches(...args),
}));
vi.mock('@/hooks/useTeamRankings', () => ({
  useTeamRankings: (...args: unknown[]) => mockUseTeamRankings(...args),
}));
vi.mock('@/hooks/live-scoring/useLiveProgress', () => ({
  useLiveProgressCheck: (...args: unknown[]) => mockUseLiveProgressCheck(...args),
}));
vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: (...args: unknown[]) => mockUseTeamsQuery(...args),
}));
vi.mock('@/hooks/teams/useTeamSeasonResults', () => ({
  useTeamSeasonResults: (...args: unknown[]) => mockUseTeamSeasonResults(...args),
}));

// SeoHead side-effects into document.head and renders nothing into the body,
// so a recorder that returns null is behaviourally identical here and lets the
// canonical address be asserted without waiting on Helmet's flush.
vi.mock('@/components/seo/SeoHead', () => ({
  default: (props: Record<string, unknown>) => {
    mockSeoHead(props);
    return null;
  },
}));
vi.mock('@/components/ui/skeleton', () => ({ Skeleton: () => <div>Loading team details...</div> }));
vi.mock('@/components/teams/TeamDetailsStickyNav', () => ({
  default: () => {
    mockStickyNav();
    return <p>Sticky Nav</p>;
  },
}));
vi.mock('@/components/navigation/PageBreadcrumbs', () => ({
  default: () => <nav aria-label="breadcrumbs">Team Breadcrumbs</nav>,
}));
vi.mock('@/components/teams/TeamHeader', () => ({
  default: ({ team }: { team: { name: string } }) => {
    mockTeamHeader(team);
    return <h1>{team.name}</h1>;
  },
}));
vi.mock('@/components/teams/TeamPerformanceCards', () => ({
  default: ({ wins, losses }: { wins: number; losses: number }) => (
    <>
      <p>Performance Cards</p>
      <p data-testid="current-record">{`${wins}-${losses}`}</p>
    </>
  ),
}));
vi.mock('@/components/teams/LastSeasonCards', () => ({
  default: ({
    seasons,
    error,
    onRetry,
    fallback,
    story,
  }: {
    seasons: { seasonName: string }[] | undefined;
    error: unknown;
    onRetry: () => void;
    fallback: React.ReactNode;
    story?: (seasonId: string) => React.ReactNode;
  }) => (
    <div>
      {story?.('fall')}
      <p>Last Season Cards {seasons?.map((season) => season.seasonName).join(', ')}</p>
      {Boolean(error) && (
        <button type="button" onClick={onRetry}>
          Last season Try again
        </button>
      )}
      <div data-testid="last-season-fallback">{fallback}</div>
    </div>
  ),
}));
vi.mock('@/components/teams/seasonCard/LastSeasonStory', () => ({
  default: ({ seasonId, cardPath }: { seasonId: string; cardPath: string }) => (
    <p>
      Story of {seasonId}, card at {cardPath}
    </p>
  ),
}));
vi.mock('@/components/teams/seasonCard/TeamSeasonCard', () => ({
  default: ({
    season,
    header,
    figures,
  }: {
    season: string;
    header: React.ReactNode;
    figures: (isUnderCard: boolean) => React.ReactNode;
  }) => (
    <div>
      <p>Season card {season}</p>
      {season === 'last' ? figures(true) : [header, figures(false)]}
    </div>
  ),
}));
vi.mock('@/components/teams/PlayerList', () => ({ default: () => <p>Roster Section</p> }));
vi.mock('@/components/ui/CollapsibleSection', () => ({
  CollapsibleSection: ({
    title,
    children,
    defaultOpen,
    summaryValue,
  }: {
    title: string;
    children: React.ReactNode;
    defaultOpen?: boolean;
    summaryValue?: string;
  }) => (
    <section data-open={defaultOpen ? 'true' : 'false'} data-summary={summaryValue ?? ''}>
      <h2>{title}</h2>
      {children}
    </section>
  ),
}));
vi.mock('@/components/teams/StatBreakdown', () => ({ default: () => <p>Stat Breakdown</p> }));
vi.mock('@/components/teams/TeamAdvancedStatsSection', () => ({
  default: ({ teamId }: { teamId: string }) => {
    mockAdvancedStatsSection(teamId);
    return <p>Advanced Stats</p>;
  },
}));
vi.mock('@/components/teams/TeamReportCard', () => ({
  default: ({
    initialMode,
    hasPastSeasons,
  }: {
    initialMode?: string;
    hasPastSeasons?: boolean;
  }) => (
    <p data-testid="report-card" data-has-past={String(hasPastSeasons)}>
      {initialMode}
    </p>
  ),
}));
vi.mock('@/components/teams/RivalryHighlights', () => ({ default: () => <p>Rivalries</p> }));
vi.mock('@/components/stats/HeadToHeadRecords', () => ({ default: () => <p>Head to Head</p> }));
vi.mock('@/components/teams/MatchList', () => ({
  default: ({
    matches,
    defaultOpen,
    hasError,
    past,
  }: {
    matches: unknown[];
    defaultOpen?: boolean;
    hasError?: boolean;
    past?: { kind: string; seasonName?: string };
  }) => (
    <p
      data-testid="match-history"
      data-open={defaultOpen ? 'true' : 'false'}
      data-has-error={hasError ? 'true' : 'false'}
      data-past={past ? (past.seasonName ?? past.kind) : 'none'}
    >
      {matches.length === 0 ? 'No match history' : 'Match History Loaded'}
    </p>
  ),
}));
vi.mock('@/components/teams/TeamTotals', () => ({ default: () => <p>Career Totals</p> }));
vi.mock('@/components/teams/TeamCareerPowerScoreChart', () => ({
  default: () => <p>Power Score Chart</p>,
}));
vi.mock('@/components/badges/TeamBadgeCollection', () => ({ default: () => <p>Team Badges</p> }));

const createTestQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

// MemoryRouter gives a plain first entry the key 'default', as a direct or shared
// link gets in the browser. An entry with its own key reads as in-app navigation.
const renderPage = (
  initialEntry: string | { pathname: string; state?: unknown; key?: string } = '/teams/falcons'
) => {
  const queryClient = createTestQueryClient();
  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/teams/:teamId" element={<TeamDetails />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>
  );
};

describe('TeamDetails page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetEntryMemoryForTests();
    mockUseResolveTeamSlug.mockReturnValue({ teamId: 't-1', isResolving: false });
    mockUseTeamDetails.mockReturnValue({
      team: {
        id: 't-1',
        name: 'Falcons',
        wins: 4,
        losses: 2,
        players: [],
        power_score: 82,
        sos: 0.6,
        game_wins: 10,
        game_losses: 5,
        close_match_losses: 1,
        win_percentage: 0.67,
        game_win_percentage: 0.67,
      },
      isLoading: false,
    });
    mockUseTeamMatches.mockReturnValue({
      pastMatches: [{ id: 'm1' }],
      upcomingMatches: [],
      isLoadingMatches: false,
      isMatchesError: false,
    });
    mockUseLiveProgressCheck.mockReturnValue({ liveProgress: new Map(), failedCheck: null });
    mockUseTeamRankings.mockReturnValue({ rankings: [{ teamId: 't-1', rankChange: 1 }] });
    // The canonical address is only the readable one when that address leads
    // back to this team, so the list has to hold it.
    mockUseTeamsQuery.mockReturnValue({ data: [{ id: 't-1', name: 'Falcons' }] });
    mockUseTeamSeasonResults.mockReturnValue({
      data: [{ seasonName: 'Fall 2026' }],
      isLoading: false,
      error: null,
    });
  });

  it('shows the season card only on its own link', async () => {
    const id = '02572002-9c31-467c-99db-bd3bbf2cdf7c';
    const { unmount } = renderPage(`/teams/falcons?card=${id}&moment=first-win`);
    expect(await screen.findByText(`Season card ${id}`)).toBeInTheDocument();
    unmount();
    const last = renderPage('/teams/falcons?card=last');
    expect(await screen.findByText('Season card last')).toBeInTheDocument();
    last.unmount();
    // The normal page, and a link that names no season.
    for (const address of ['/teams/falcons', '/teams/falcons?card=nonsense']) {
      const page = renderPage(address);
      expect(await screen.findByText('Roster Section')).toBeInTheDocument();
      expect(screen.queryByText(/^Season card/)).not.toBeInTheDocument();
      page.unmount();
    }
  });

  it('gives the section bar one Overview on every kind of top', async () => {
    const id = '02572002-9c31-467c-99db-bd3bbf2cdf7c';
    for (const address of ['', '?card=last', `?card=${id}`]) {
      const page = renderPage(`/teams/falcons${address}`);
      // There before the lazy card is: the bar looks for its sections once.
      expect(page.container.querySelectorAll('#performance')).toHaveLength(1);
      if (address) await screen.findByText(/^Season card/);
      expect(page.container.querySelectorAll('#performance')).toHaveLength(1);
      page.unmount();
    }
  });

  it('shows this season’s figures under a card, and never last season’s a second time', async () => {
    const page = renderPage('/teams/falcons?card=last');
    expect(await screen.findByText('This season')).toBeInTheDocument();
    expect(screen.getByText('Performance Cards')).toBeInTheDocument();
    page.unmount();

    mockUseTeamDetails.mockReturnValue({
      team: { id: 't-1', name: 'Falcons', wins: 0, losses: 0, power_score: null, players: [] },
      isLoading: false,
    });
    const offSeason = renderPage('/teams/falcons?card=last');
    expect(await screen.findByText('Season card last')).toBeInTheDocument();
    expect(screen.queryByText(/^Last Season Cards/)).not.toBeInTheDocument();
    expect(screen.queryByText('This season')).not.toBeInTheDocument();
    offSeason.unmount();
    // With no card to show, the normal figures are back.
    renderPage('/teams/falcons?card=02572002-9c31-467c-99db-bd3bbf2cdf7c');
    expect(await screen.findByText(/^Last Season Cards/)).toBeInTheDocument();
  });

  it('tells last season’s story between seasons, and opens its card as another page', async () => {
    mockUseTeamDetails.mockReturnValue({
      team: { id: 't-1', name: 'Falcons', wins: 0, losses: 0, power_score: null, players: [] },
      isLoading: false,
    });
    const byName = renderPage('/teams/falcons');
    expect(await screen.findByText('Story of fall, card at /teams/t-1')).toBeInTheDocument();
    byName.unmount();
    const byId = renderPage('/teams/t-1');
    expect(await screen.findByText('Story of fall, card at /teams/falcons')).toBeInTheDocument();
    byId.unmount();
    // Its name leads to an older team, so the id is the only address: the card still gets another.
    mockUseTeamsQuery.mockReturnValue({
      data: [
        { id: 't-0', name: 'Falcons' },
        { id: 't-1', name: 'Falcons' },
      ],
    });
    const sharedName = renderPage('/teams/t-1');
    expect(await screen.findByText('Story of fall, card at /teams/t-1/')).toBeInTheDocument();
    sharedName.unmount();
    // Not on the page of a card that cannot be shown: this is the same card.
    renderPage('/teams/falcons?card=02572002-9c31-467c-99db-bd3bbf2cdf7c');
    expect(await screen.findByText(/^Last Season Cards/)).toBeInTheDocument();
    expect(screen.queryByText(/^Story of/)).not.toBeInTheDocument();
  });

  it('passes route param into slug resolver and renders success module wiring', () => {
    renderPage('/teams/falcons');
    expect(mockUseResolveTeamSlug).toHaveBeenCalledWith('falcons');
    expect(screen.getByText('Sticky Nav')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Falcons' })).toBeInTheDocument();
    expect(screen.getByText('Performance Cards')).toBeInTheDocument();
    expect(screen.getByText('Match History Loaded')).toBeInTheDocument();
    expect(mockTeamHeader).toHaveBeenCalled();
    expect(mockAdvancedStatsSection).toHaveBeenCalledWith('t-1');
  });

  describe('the link to Compare', () => {
    const compareLink = () => screen.queryByRole('link', { name: 'Compare with another team' });

    it('opens Compare with this team already chosen', () => {
      renderPage();

      expect(compareLink()).toHaveAttribute('href', '/compare?team1=t-1');
      expect(compareLink()).toHaveClass('min-h-11');
      // In view under the figures, not inside a closed section.
      expect(compareLink()?.closest('[data-open]')).toBeNull();
    });

    // Compare lists no Hidden team, so the link would open an empty side.
    it.each(['Hidden', 'Hidden2'])('is left out for a team in %s', (divisionName) => {
      mockUseTeamDetails.mockReturnValue({
        team: { id: 't-1', name: 'Falcons', wins: 1, losses: 0, players: [], divisionName },
        isLoading: false,
      });
      renderPage();

      expect(screen.getByRole('heading', { name: 'Falcons' })).toBeInTheDocument();
      expect(compareLink()).not.toBeInTheDocument();
    });
  });

  describe('a team with no result this season', () => {
    const noResults = {
      id: 't-1',
      name: 'Falcons',
      wins: 0,
      losses: 0,
      players: [],
      power_score: null,
      sos: null,
      game_wins: 0,
      game_losses: 0,
      close_match_losses: 0,
      win_percentage: 0,
      game_win_percentage: 0,
    };

    it('shows last season in place of the empty cards, and no 0-0 in the stats header', async () => {
      mockUseTeamDetails.mockReturnValue({ team: noResults, isLoading: false });
      mockUseTeamMatches.mockReturnValue({
        pastMatches: [],
        upcomingMatches: [],
        isLoadingMatches: false,
      });
      renderPage();

      expect(screen.getByText('Last Season Cards Fall 2026')).toBeInTheDocument();
      // The page owns the read and keeps it on for this team.
      expect(mockUseTeamSeasonResults).toHaveBeenLastCalledWith('t-1', true);
      // The plain cards are only the fallback for a read with no answer yet.
      expect(screen.getByTestId('last-season-fallback')).toHaveTextContent('Performance Cards');
      const stats = screen.getByRole('heading', { name: 'Stats & Report Card' }).closest('section');
      expect(stats).toHaveAttribute('data-summary', '');
      // No block of zeros, and the report card starts on the team's career.
      expect(screen.queryByText('Stat Breakdown')).not.toBeInTheDocument();
      expect(await screen.findByTestId('report-card')).toHaveTextContent('career');
      // Career still opens by default.
      const career = screen
        .getByRole('heading', { name: 'Career & Achievements' })
        .closest('section');
      expect(career).toHaveAttribute('data-open', 'true');
    });

    // A veteran, a new team and a failed read each get their own words.
    it.each([
      ['a team that played before', undefined, 'Fall 2026', 'true'],
      ['a team that never played', { data: [], isLoading: false, error: null }, 'none', 'false'],
      [
        'past seasons that failed to load',
        { data: undefined, isLoading: false, error: new Error('offline') },
        'unknown',
        'true',
      ],
    ])('tells the match list and the report card about %s', async (_name, read, past, hasPast) => {
      mockUseTeamDetails.mockReturnValue({ team: noResults, isLoading: false });
      if (read) mockUseTeamSeasonResults.mockReturnValue({ refetch: vi.fn(), ...read });
      renderPage();

      expect(screen.getByTestId('match-history')).toHaveAttribute('data-past', past);
      expect(await screen.findByTestId('report-card')).toHaveAttribute('data-has-past', hasPast);
    });

    it('reads no stored wins or losses as no result yet, and the plain cards as 0-0', () => {
      // A team row before its first result can hold no counts at all.
      mockUseTeamDetails.mockReturnValue({
        team: { ...noResults, wins: null, losses: null },
        isLoading: false,
      });
      renderPage();

      expect(screen.getByText('Last Season Cards Fall 2026')).toBeInTheDocument();
      expect(mockUseTeamSeasonResults).toHaveBeenLastCalledWith('t-1', true);
      expect(screen.getByTestId('current-record')).toHaveTextContent('0-0');
    });

    it('keeps the current cards for a team with only ties (it has a Power Score)', () => {
      mockUseTeamDetails.mockReturnValue({
        team: { ...noResults, power_score: 41.5 },
        isLoading: false,
      });
      renderPage();

      expect(screen.queryByText(/Last Season Cards/)).not.toBeInTheDocument();
      expect(screen.getByText('Performance Cards')).toBeInTheDocument();
    });
  });

  it('reads the last season again from its Try again after a failed read', () => {
    const refetch = vi.fn(() => Promise.resolve());
    mockUseTeamDetails.mockReturnValue({
      team: { id: 't-1', name: 'Falcons', wins: 0, losses: 0, players: [], power_score: null },
      isLoading: false,
    });
    mockUseTeamSeasonResults.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('offline'),
      refetch,
    });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Last season Try again' }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the current cards and the record in the stats header once the team has played', async () => {
    renderPage();

    expect(screen.queryByText(/Last Season Cards/)).not.toBeInTheDocument();
    // The last-season read is off for a team with a result this season.
    expect(mockUseTeamSeasonResults).toHaveBeenLastCalledWith('t-1', false);
    const stats = screen.getByRole('heading', { name: 'Stats & Report Card' }).closest('section');
    expect(stats).toHaveAttribute('data-summary', '4-2');
    expect(screen.getByText('Stat Breakdown')).toBeInTheDocument();
    expect(await screen.findByTestId('report-card')).toHaveTextContent('season');
  });

  it('shows loading UI and hides success modules while data is loading', () => {
    mockUseTeamDetails.mockReturnValue({ team: null, isLoading: true });
    renderPage();
    expect(screen.getAllByText('Loading team details...').length).toBeGreaterThan(0);
    expect(screen.queryByText('Performance Cards')).not.toBeInTheDocument();
    // The last-season read starts beside the team read, not after it: in the
    // off-season waiting for the team made the top cards arrive seconds late.
    expect(mockUseTeamSeasonResults).toHaveBeenCalledWith('t-1', true);
  });

  it('shows not-found fallback message and action when resolved team does not exist', () => {
    mockUseTeamDetails.mockReturnValue({ team: null, isLoading: false });
    renderPage();
    expect(screen.getByText('Team Not Found')).toBeInTheDocument();
    expect(screen.getByText("The team you're looking for doesn't exist.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Teams' }));
    expect(mockNavigate).toHaveBeenCalledWith('/teams');
  });

  it('says the team could not be loaded, with a retry, when the fetch fails', () => {
    const refetchTeam = vi.fn();
    mockUseTeamDetails.mockReturnValue({
      team: undefined,
      isLoading: false,
      error: new Error('network down'),
      refetch: refetchTeam,
    });
    renderPage();

    // A dropped connection is not a missing team.
    expect(screen.queryByText('Team Not Found')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    // One full stop, not two: getUIErrorMessage adds the ". Please try again."
    expect(screen.getByText('We could not load this team. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(refetchTeam).toHaveBeenCalledTimes(1);
  });

  it('treats NotFoundError as a missing team, not a retryable load failure', () => {
    mockUseResolveTeamSlug.mockReturnValue({
      teamId: '11111111-2222-3333-4444-555555555555',
      isResolving: false,
    });
    mockUseTeamDetails.mockReturnValue({
      team: undefined,
      isLoading: false,
      error: new NotFoundError('Team'),
      refetch: vi.fn(),
    });
    renderPage('/teams/11111111-2222-3333-4444-555555555555');

    expect(screen.getByText('Team Not Found')).toBeInTheDocument();
    expect(screen.getByText("The team you're looking for doesn't exist.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
  });

  it('says the team could not be loaded, with a retry, when the teams list fails on a readable-name address', () => {
    const refetchTeams = vi.fn();
    mockUseResolveTeamSlug.mockReturnValue({ teamId: undefined, isResolving: false });
    mockUseTeamDetails.mockReturnValue({
      team: undefined,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseTeamsQuery.mockReturnValue({
      data: undefined,
      error: new Error('network down'),
      refetch: refetchTeams,
    });
    renderPage('/teams/falcons');

    // The list never loaded, so we cannot say the team does not exist.
    expect(screen.queryByText('Team Not Found')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(refetchTeams).toHaveBeenCalledTimes(1);
  });

  it('still says not found when the teams list loaded and holds no match for the name', () => {
    mockUseResolveTeamSlug.mockReturnValue({ teamId: undefined, isResolving: false });
    mockUseTeamDetails.mockReturnValue({
      team: undefined,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    // A background refresh failed, but the list we hold answers the question.
    mockUseTeamsQuery.mockReturnValue({
      data: [{ id: 't-9', name: 'Eagles' }],
      error: new Error('refresh failed'),
      refetch: vi.fn(),
    });
    renderPage('/teams/falcons');

    expect(screen.getByText('Team Not Found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
  });

  it('still lets the visitor go back to the teams list when the fetch fails', () => {
    mockUseTeamDetails.mockReturnValue({
      team: undefined,
      isLoading: false,
      error: new Error('network down'),
      refetch: vi.fn(),
    });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Teams' }));

    expect(mockNavigate).toHaveBeenCalledWith('/teams');
  });

  it('offers a retry when only the match data failed, instead of reading as no matches', () => {
    const refetchMatches = vi.fn();
    mockUseTeamMatches.mockReturnValue({
      pastMatches: [],
      upcomingMatches: [],
      isLoadingMatches: false,
      matchesError: new Error('boom'),
      isMatchesError: true,
      refetchMatches,
    });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(refetchMatches).toHaveBeenCalledTimes(1);
  });

  it('words the match error with one full stop and tells Match History it failed', () => {
    mockUseTeamMatches.mockReturnValue({
      pastMatches: [],
      upcomingMatches: [],
      isLoadingMatches: false,
      matchesError: new Error('boom'),
      isMatchesError: true,
      refetchMatches: vi.fn(),
    });
    renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Match data: Matches could not be loaded. Please try again.'
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('..');
    // The empty text must not say "no history" when the matches failed to load.
    expect(screen.getByTestId('match-history')).toHaveAttribute('data-has-error', 'true');
  });

  // A failed refresh keeps the answer the page already had, so nothing is missing.
  describe('a failed refresh of the matches', () => {
    const failedRefresh = {
      isLoadingMatches: false,
      matchesError: new Error('boom'),
      isMatchesError: false,
      refetchMatches: vi.fn(),
    };
    const career = () =>
      screen.getByRole('heading', { name: 'Career & Achievements' }).closest('section');

    it('keeps the next match and the history, with no alert', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-10-08T16:00:00.000Z'));
      onTestFinished(() => {
        vi.useRealTimers();
      });
      mockUseTeamMatches.mockReturnValue({
        ...failedRefresh,
        pastMatches: [{ id: 'm1' }],
        upcomingMatches: [
          {
            id: 'm-next',
            team1Id: 't-1',
            team2Id: 't-2',
            date: '2026-10-08T23:30:00.000Z',
            iscompleted: false,
            team2Details: { name: 'Hawks', image_url: null, logo_url: null },
          },
        ],
      });
      renderPage();

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Next match' })).toHaveTextContent('vs Hawks');
      expect(screen.getByText('Match History Loaded')).toBeInTheDocument();
      expect(screen.getByTestId('match-history')).toHaveAttribute('data-has-error', 'false');
      expect(screen.getByTestId('match-history')).toHaveAttribute('data-open', 'true');
    });

    // "No match yet" was a real answer. The failed refresh does not undo it.
    it('still reads as no match played after an empty answer, also once it loads again', () => {
      mockUseTeamMatches.mockReturnValue({
        ...failedRefresh,
        pastMatches: [],
        upcomingMatches: [],
      });
      const { unmount } = renderPage();

      const expectNoMatchPlayed = () => {
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(career()).toHaveAttribute('data-open', 'true');
        expect(screen.getByTestId('match-history')).toHaveAttribute('data-open', 'false');
        expect(screen.getByTestId('match-history')).toHaveAttribute('data-has-error', 'false');
      };
      expectNoMatchPlayed();
      unmount();

      mockUseTeamMatches.mockReturnValue({
        ...failedRefresh,
        matchesError: null,
        pastMatches: [],
        upcomingMatches: [],
      });
      renderPage();
      expectNoMatchPlayed();
    });
  });

  it('does not flag Match History as failed when the matches loaded', () => {
    renderPage();
    expect(screen.getByTestId('match-history')).toHaveAttribute('data-has-error', 'false');
  });

  it('shows the next match, linked to the schedule night, for anyone', () => {
    // The strip now skips a match 16+ hours old, so pin "now" before 8 October.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-08T16:00:00.000Z'));
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mockUseTeamMatches.mockReturnValue({
      pastMatches: [],
      upcomingMatches: [
        {
          id: 'm-next',
          team1Id: 't-1',
          team2Id: 't-2',
          date: '2026-10-08T23:30:00.000Z',
          iscompleted: false,
          team2Details: { name: 'Hawks', image_url: null, logo_url: null },
        },
      ],
      isLoadingMatches: false,
    });
    renderPage();

    const strip = screen.getByRole('region', { name: 'Next match' });
    expect(strip).toHaveTextContent('vs Hawks');
    expect(screen.getByRole('link', { name: /next match/i })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/schedule\?date=\d{4}-\d{2}-\d{2}#match-m-next$/)
    );
  });

  // Last week's match was never scored. It is owed a score, so tonight's match
  // is the next one, not last week's.
  it("skips last week's unscored match and shows tonight's as next", () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-15T21:00:00.000Z')); // Thu 15 Oct, 5 PM EDT
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mockUseTeamMatches.mockReturnValue({
      pastMatches: [],
      upcomingMatches: [
        {
          id: 'm-last-week',
          team1Id: 't-1',
          team2Id: 't-3',
          date: '2026-10-08T23:30:00.000Z',
          iscompleted: false,
          team2Details: { name: 'Owls', image_url: null, logo_url: null },
        },
        {
          id: 'm-tonight',
          team1Id: 't-1',
          team2Id: 't-2',
          date: '2026-10-15T23:30:00.000Z',
          iscompleted: false,
          team2Details: { name: 'Hawks', image_url: null, logo_url: null },
        },
      ],
      isLoadingMatches: false,
    });
    renderPage();

    const strip = screen.getByRole('region', { name: 'Next match' });
    expect(strip).toHaveTextContent('vs Hawks');
    expect(strip).not.toHaveTextContent('Owls');
  });

  describe('the next match while live scoring runs', () => {
    const open = (id: string, date: string, name: string) => ({
      id,
      team1Id: 't-1',
      team2Id: `team-${id}`,
      date,
      iscompleted: false,
      team2Details: { name, image_url: null, logo_url: null },
    });
    const lastWeek = open('m-last-week', '2026-10-08T23:30:00.000Z', 'Owls');
    const early = open('m-early', '2026-10-15T23:00:00.000Z', 'Hawks');
    const late = open('m-late', '2026-10-16T00:30:00.000Z', 'Crows');
    const nextWeek = open('m-next-week', '2026-10-22T23:30:00.000Z', 'Doves');
    const live = (id: string, isDecided: boolean) => [
      id,
      { isDecided, gameWins: { 't-1': isDecided ? 2 : 1 } },
    ];

    const renderNight = (matches: unknown[], progress: unknown[]) => {
      mockUseTeamMatches.mockReturnValue({
        pastMatches: [],
        upcomingMatches: matches,
        isLoadingMatches: false,
      });
      mockUseLiveProgressCheck.mockReturnValue({
        liveProgress: new Map(progress as [string, unknown][]),
        failedCheck: null,
      });
      renderPage();
    };
    const strip = () => screen.queryByRole('region', { name: 'Next match' });

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-10-15T23:45:00.000Z')); // Thu 15 Oct, 7:45 PM EDT
      onTestFinished(() => {
        vi.useRealTimers();
      });
    });

    it('shows the match after one that live scoring decided', () => {
      renderNight([early, late], [live('m-early', true)]);
      expect(strip()).toHaveTextContent('vs Crows');
    });

    it('keeps a match that is still in play', () => {
      renderNight([early, late], [live('m-early', false)]);
      expect(strip()).toHaveTextContent('vs Hawks');
    });

    it('shows no next match when live scoring decided the last one', () => {
      renderNight([late], [live('m-late', true)]);
      expect(strip()).not.toBeInTheDocument();
    });

    it('keeps the first open match with no live answer', () => {
      renderNight([early, late], []);
      expect(strip()).toHaveTextContent('vs Hawks');
    });

    it('keeps a match on a later night, also with decided games on record', () => {
      renderNight([nextWeek], [live('m-next-week', true)]);
      expect(strip()).toHaveTextContent('vs Doves');
    });

    it("asks only for tonight's open matches, not the overdue or later ones", () => {
      renderNight([lastWeek, early, late, nextWeek], []);
      expect(mockUseLiveProgressCheck).toHaveBeenLastCalledWith(['m-early', 'm-late']);
    });
  });

  // A wide page puts the top in two columns (the @5xl classes): the team on the
  // left, the next match and the figures on the right. The page order must not
  // change, so reading and Tab order stay: name, next match, then the figures.
  it('keeps the name, next match and figures in page order, in one container', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-08T16:00:00.000Z'));
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mockUseTeamMatches.mockReturnValue({
      pastMatches: [],
      upcomingMatches: [
        {
          id: 'm-next',
          team1Id: 't-1',
          team2Id: 't-2',
          date: '2026-10-08T23:30:00.000Z',
          iscompleted: false,
          team2Details: { name: 'Hawks', image_url: null, logo_url: null },
        },
      ],
      isLoadingMatches: false,
    });
    const { container } = renderPage();

    const heading = screen.getByRole('heading', { level: 1, name: 'Falcons' });
    const next = screen.getByRole('region', { name: 'Next match' });
    const performance = container.querySelector('#performance') as HTMLElement;
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(heading, next)).toBe(true);
    expect(follows(next, performance)).toBe(true);

    const box = heading.closest('.\\@container');
    expect(box).toContainElement(next);
    expect(box).toContainElement(performance);
    expect(box).not.toContainElement(screen.getByText('Roster Section'));
    // Phone spacing is the page's own; the columns start only at @5xl.
    const columns = heading.parentElement;
    expect(columns).toHaveClass('space-y-2', 'md:space-y-4', '@5xl:grid', '@5xl:grid-cols-2');
    expect(columns).toHaveClass('@5xl:space-y-0');
    expect(performance.parentElement).toHaveClass('space-y-2', 'md:space-y-4');
    expect(performance).toHaveClass('scroll-mt-20');
  });

  it('shows no next-match strip when nothing is left to play', () => {
    renderPage();
    expect(screen.queryByRole('region', { name: 'Next match' })).not.toBeInTheDocument();
  });

  it('shows match-history empty surface when there are no past matches', () => {
    mockUseTeamMatches.mockReturnValue({
      pastMatches: [],
      upcomingMatches: [],
      isLoadingMatches: false,
    });
    renderPage();
    expect(screen.getByText('No match history')).toBeInTheDocument();
  });

  // Desktop has breadcrumbs, so the only Back button is the phone one (md:hidden).
  it('shows one Back button, hidden on desktop where the breadcrumbs sit', () => {
    renderPage();
    const backButtons = screen.getAllByRole('button', { name: /go back/i });
    expect(backButtons).toHaveLength(1);
    expect(backButtons[0].parentElement).toHaveClass('md:hidden');
    expect(screen.getByRole('navigation', { name: 'breadcrumbs' }).parentElement).toHaveClass(
      'hidden',
      'md:block'
    );
  });

  it('navigates back when Back is pressed', () => {
    renderPage({ pathname: '/teams/falcons', key: 'from-in-app-link' });
    fireEvent.click(screen.getAllByRole('button', { name: /back/i })[0]);
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('goes to the teams list when the page was opened by a direct or shared link', () => {
    // Nothing of ours sits behind the first entry; Back would leave the site.
    renderPage('/teams/falcons');
    fireEvent.click(screen.getAllByRole('button', { name: /back/i })[0]);

    expect(mockNavigate).toHaveBeenCalledWith('/teams');
    expect(mockNavigate).not.toHaveBeenCalledWith(-1);
  });

  it('still goes to the teams list when a choice gave the first entry a new key', () => {
    window.history.replaceState({ idx: 0 }, '');
    renderPage({ pathname: '/teams/falcons', key: 'other-words' });
    fireEvent.click(screen.getAllByRole('button', { name: /back/i })[0]);
    window.history.replaceState(null, '');

    expect(mockNavigate).toHaveBeenCalledWith('/teams');
  });

  it('pops history rather than pushing the origin route again', () => {
    // Arriving from /stats used to push '/stats' back on, which mounted that
    // page at the top and then smooth-scrolled down. Popping lets the origin
    // page restore its own position.
    renderPage({ pathname: '/teams/falcons', state: { from: '/stats' }, key: 'from-stats' });
    fireEvent.click(screen.getAllByRole('button', { name: /back/i })[0]);

    expect(mockNavigate).toHaveBeenCalledWith(-1);
    expect(mockNavigate).not.toHaveBeenCalledWith('/stats');
  });

  // UX audit T-03: Match History is the section a player came for, and it used
  // to cost a tap; the sections could not be linked to at all.
  describe('linking to a section', () => {
    const sectionNamed = (title: string) =>
      screen.getByRole('heading', { name: title }).closest('section');

    it('opens Match History without a tap', () => {
      renderPage();

      expect(screen.getByTestId('match-history')).toHaveAttribute('data-open', 'true');
    });

    it('leaves the other sections closed when nothing is named', () => {
      renderPage();

      expect(sectionNamed('Stats & Report Card')).toHaveAttribute('data-open', 'false');
      expect(sectionNamed('Matchups & Rivalries')).toHaveAttribute('data-open', 'false');
      expect(sectionNamed('Career & Achievements')).toHaveAttribute('data-open', 'false');
    });

    it('opens the section the address names', () => {
      renderPage('/teams/falcons#h2h');

      expect(sectionNamed('Matchups & Rivalries')).toHaveAttribute('data-open', 'true');
      expect(sectionNamed('Stats & Report Card')).toHaveAttribute('data-open', 'false');
    });

    it('scrolls to the section the address names, once the team has arrived', () => {
      const scrollIntoView = vi.fn();
      vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(scrollIntoView);

      renderPage('/teams/falcons#career');

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    // Off-season, or a team yet to play: an empty Match History would open first.
    describe('a team with no match played this season', () => {
      const noMatches = {
        pastMatches: [],
        upcomingMatches: [],
        isLoadingMatches: false,
        matchesError: null,
        isMatchesError: false,
      };

      it('opens Career & Achievements and starts Match History closed', () => {
        mockUseTeamMatches.mockReturnValue(noMatches);
        renderPage();

        expect(sectionNamed('Career & Achievements')).toHaveAttribute('data-open', 'true');
        expect(screen.getByTestId('match-history')).toHaveAttribute('data-open', 'false');
      });

      // The sections read their open state once, so it must wait for the matches.
      it('decides only after the matches have loaded', () => {
        mockUseTeamMatches.mockReturnValue({ ...noMatches, isLoadingMatches: true });
        const { rerender } = renderPage();
        expect(screen.queryByTestId('match-history')).not.toBeInTheDocument();

        mockUseTeamMatches.mockReturnValue(noMatches);
        rerender(
          <HelmetProvider>
            <QueryClientProvider client={createTestQueryClient()}>
              <MemoryRouter initialEntries={['/teams/falcons']}>
                <Routes>
                  <Route path="/teams/:teamId" element={<TeamDetails />} />
                </Routes>
              </MemoryRouter>
            </QueryClientProvider>
          </HelmetProvider>
        );

        expect(sectionNamed('Career & Achievements')).toHaveAttribute('data-open', 'true');
        expect(screen.getByTestId('match-history')).toHaveAttribute('data-open', 'false');
      });

      it('still opens Match History when the address names it', () => {
        mockUseTeamMatches.mockReturnValue(noMatches);
        renderPage('/teams/falcons#matches');

        expect(screen.getByTestId('match-history')).toHaveAttribute('data-open', 'true');
        expect(sectionNamed('Career & Achievements')).toHaveAttribute('data-open', 'false');
      });

      // Empty because the load failed, not because nothing was played.
      it('keeps the usual order when the matches failed to load', () => {
        mockUseTeamMatches.mockReturnValue({
          ...noMatches,
          matchesError: new Error('boom'),
          isMatchesError: true,
        });
        renderPage();

        expect(screen.getByTestId('match-history')).toHaveAttribute('data-open', 'true');
        expect(sectionNamed('Career & Achievements')).toHaveAttribute('data-open', 'false');
      });
    });

    it('ignores an address naming something that is not a section', () => {
      const scrollIntoView = vi.fn();
      vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(scrollIntoView);

      renderPage('/teams/falcons#nowhere');

      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(sectionNamed('Stats & Report Card')).toHaveAttribute('data-open', 'false');
    });
  });

  // A team answers at two addresses. Echoing back whichever one the visitor
  // arrived at had the same page declare itself the original twice over, so a
  // search engine saw two pages where there is one.
  describe('the address it declares as its own', () => {
    const canonicalOf = () =>
      (mockSeoHead.mock.calls.at(-1)?.[0] as { path: string } | undefined)?.path;

    it('is the readable name when reached by the readable name', () => {
      renderPage('/teams/falcons');

      expect(canonicalOf()).toBe('/teams/falcons');
    });

    it('is still the readable name when reached by the row id', () => {
      renderPage('/teams/4f1a2b3c-0000-4000-8000-000000000001');

      expect(canonicalOf()).toBe('/teams/falcons');
    });

    // teams.name has no unique constraint. The readable address reaches
    // whichever team useResolveTeamSlug finds first, so the other one must not
    // claim it: it would publish a canonical pointing at a rival's page and be
    // dropped from the index as a copy of it.
    it('is the row id when another team owns that readable address', () => {
      mockUseTeamsQuery.mockReturnValue({
        data: [
          { id: 't-0', name: 'Falcons' },
          { id: 't-1', name: 'Falcons' },
        ],
      });

      renderPage('/teams/falcons');

      expect(canonicalOf()).toBe('/teams/t-1');
    });

    it('sends the same address into the structured data', () => {
      renderPage('/teams/4f1a2b3c-0000-4000-8000-000000000001');

      const props = mockSeoHead.mock.calls.at(-1)?.[0] as {
        jsonLd: { url: string };
      };
      expect(props.jsonLd.url).toBe('https://717rec.app/teams/falcons');
    });
  });
});
