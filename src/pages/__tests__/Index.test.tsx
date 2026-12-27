import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Index from '../Index';

const mockUseTeams = vi.fn();
const mockUsePendingScoresMatches = vi.fn();
const mockUseHeroCards = vi.fn();
const mockUseWeeklyPowerScoreTrends = vi.fn();
const mockUseWeeklyRecap = vi.fn();
const mockUsePublishedRecapEdition = vi.fn();
const mockUseConfirmationSeason = vi.fn();
const mockUseMyNextMatch = vi.fn();
const mockUseIsMobile = vi.fn();
const mockUseActiveSeason = vi.fn();
const mockUsePlayoffActiveSeason = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useTeams', () => ({ useTeams: () => mockUseTeams() }));
vi.mock('@/hooks/usePendingScoresMatches', () => ({
  usePendingScoresMatches: () => mockUsePendingScoresMatches(),
}));
vi.mock('@/hooks/useHeroCards', () => ({ useHeroCards: () => mockUseHeroCards() }));
vi.mock('@/hooks/useWeeklyPowerScoreTrends', () => ({
  useWeeklyPowerScoreTrends: (...args: unknown[]) => mockUseWeeklyPowerScoreTrends(...args),
}));
vi.mock('@/hooks/useWeeklyRecap', () => ({ useWeeklyRecap: () => mockUseWeeklyRecap() }));
vi.mock('@/hooks/useRecapEditions', () => ({
  usePublishedRecapEdition: () => mockUsePublishedRecapEdition(),
}));
vi.mock('@/hooks/useSeasonParticipation', () => ({
  useConfirmationSeason: () => mockUseConfirmationSeason(),
}));
vi.mock('@/hooks/useMyNextMatch', () => ({ useMyNextMatch: () => mockUseMyNextMatch() }));
vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => mockUseActiveSeason(),
  usePlayoffActiveSeason: () => mockUsePlayoffActiveSeason(),
}));
vi.mock('@/components/home/PlayoffRunCard', () => ({
  default: ({ seasonId }: { seasonId: string }) => <p>Playoff run in {seasonId}</p>,
}));
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockUseIsMobile() }));

vi.mock('@/components/seo/SeoHead', () => ({ default: () => null }));
vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/home/HeroSection', () => ({ default: () => <p>Hero Section</p> }));
vi.mock('@/components/hero/HeroCardSkeleton', () => ({
  default: () => <p>Loading hero cards...</p>,
}));
vi.mock('@/components/home/MyNextMatchSkeleton', () => ({
  default: () => <p>Loading next match...</p>,
}));
vi.mock('@/components/home/TeamOfTheWeekSkeleton', () => ({
  default: () => <p>Loading team of week...</p>,
}));
vi.mock('@/components/home/WeeklyRecapSkeleton', () => ({
  default: () => <p>Loading recap...</p>,
}));
vi.mock('@/components/home/LeagueHistoryBar', () => ({ default: () => <p>League History</p> }));
vi.mock('@/components/home/OffseasonSection', () => ({ default: () => <p>Offseason</p> }));
vi.mock('@/components/home/MyMatchesSection', () => ({
  default: () => <p>My Matches</p>,
  OffSeasonCareerLine: ({ team }: { team: { name: string } }) => (
    <p>Off-season line for {team.name}</p>
  ),
}));
vi.mock('@/components/home/PendingScoresCard', () => ({ default: () => <p>Pending Scores</p> }));
vi.mock('@/components/home/TeamOfTheWeekCard', () => ({ default: () => <p>Team Of Week</p> }));
vi.mock('@/components/home/WeeklyRecapCard', () => ({ default: () => <p>Weekly Recap</p> }));
vi.mock('@/components/hero/HeroCard', () => ({ default: () => <p>Hero Card</p> }));
vi.mock('@/components/hero/ParticipationHeroCard', () => ({
  default: () => <p>Participation Card</p>,
}));
vi.mock('@/components/home/ContactCard', () => ({ default: () => <p>Contact Card</p> }));
vi.mock('@/components/home/TopTeams', () => ({
  default: ({ teams }: { teams: Array<{ id: string }> }) =>
    teams.length ? <p>Top Teams Loaded</p> : <p>No Top Teams</p>,
}));

const createTestQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
const renderPage = () =>
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter>
        <Index />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('Index page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseIsMobile.mockReturnValue(false);
    mockUseTeams.mockReturnValue({ teams: [{ id: 't-1', power_score: 80 }], isLoading: false });
    mockUsePendingScoresMatches.mockReturnValue({ matches: [], isLoading: false });
    mockUseHeroCards.mockReturnValue({ data: [{ id: 'h-1' }], isLoading: false });
    mockUseWeeklyPowerScoreTrends.mockReturnValue({
      data: { trends: [], latestWeek: 5 },
      isLoading: false,
    });
    mockUseWeeklyRecap.mockReturnValue({ data: { hasData: false }, isLoading: false });
    // Default: nothing published, so the page shows the live recap card.
    mockUsePublishedRecapEdition.mockReturnValue({ data: null, isLoading: false });
    mockUseConfirmationSeason.mockReturnValue({ data: null });
    mockUseActiveSeason.mockReturnValue({ data: { id: 's-1' }, isPending: false, isError: false });
    mockUseMyNextMatch.mockReturnValue({
      isLoading: false,
      hasTeamMembership: false,
      matches: [],
      myTeam: null,
      isPreviousMatches: false,
      overdueMatches: [],
    });
  });

  it('shows hero loading state and hides rendered hero cards', () => {
    mockUseHeroCards.mockReturnValue({ data: [], isLoading: true });
    renderPage();
    expect(screen.getByText('Loading hero cards...')).toBeInTheDocument();
    expect(screen.queryByText('Hero Card')).not.toBeInTheDocument();
  });

  it('wires success modules for default home state', async () => {
    renderPage();
    expect(screen.getByText('Hero Section')).toBeInTheDocument();
    expect(screen.getByText('Loading hero cards...')).toBeInTheDocument();
    // TopTeams and ContactCard are lazy + Suspense, so resolve asynchronously
    expect(await screen.findByText('Top Teams Loaded')).toBeInTheDocument();
    expect(await screen.findByText('Contact Card')).toBeInTheDocument();
    expect(screen.queryByText('My Matches')).not.toBeInTheDocument();
  });

  // After the default-state test on purpose: that test expects the lazy hero
  // card still loading, and React.lazy stays resolved once a test loads it.
  it('shows every hero card, with no entrance delay', async () => {
    mockUseHeroCards.mockReturnValue({
      data: [{ id: 'h-1' }, { id: 'h-2' }, { id: 'h-3' }, { id: 'h-4' }],
      isLoading: false,
    });
    const { container } = renderPage();

    expect(await screen.findAllByText('Hero Card')).toHaveLength(4);
    expect(container.querySelector('[class*="animation-delay"]')).toBeNull();
  });

  it('leaves the top-teams block out when no teams are available', () => {
    mockUseTeams.mockReturnValue({ teams: [], isLoading: false });
    renderPage();
    expect(screen.queryByText('No Top Teams')).not.toBeInTheDocument();
    expect(screen.queryByText('Top Teams Loaded')).not.toBeInTheDocument();
  });

  it('shows next-match section only when user has team membership and matches', () => {
    mockUseMyNextMatch.mockReturnValue({
      isLoading: false,
      hasTeamMembership: true,
      matches: [{ match: { id: 'm1' } }],
      myTeam: { id: 't-1' },
      isPreviousMatches: false,
      overdueMatches: [],
    });
    renderPage();
    expect(screen.getByText('My Matches')).toBeInTheDocument();
  });

  // A team whose only open match is last week's unscored one still gets the
  // card, so the "Score owed" line can show.
  it('shows the next-match section when only a score is owed', () => {
    mockUseMyNextMatch.mockReturnValue({
      isLoading: false,
      hasTeamMembership: true,
      matches: [],
      myTeam: { id: 't-1' },
      isPreviousMatches: false,
      overdueMatches: [{ match: { id: 'm-owed' } }],
    });
    renderPage();
    expect(screen.getByText('My Matches')).toBeInTheDocument();
  });

  it('hides the next-match section with no matches and nothing owed', () => {
    mockUseMyNextMatch.mockReturnValue({
      isLoading: false,
      hasTeamMembership: true,
      matches: [],
      myTeam: { id: 't-1' },
      isPreviousMatches: false,
      overdueMatches: [],
    });
    renderPage();
    expect(screen.queryByText('My Matches')).not.toBeInTheDocument();
  });

  // Phones: the next match comes before the hero cards, and League History
  // shows on every width (the phone quick links grid is gone).
  it('puts my next match above the hero cards and shows League History on phones', () => {
    mockUseIsMobile.mockReturnValue(true);
    mockUseHeroCards.mockReturnValue({ data: [], isLoading: true });
    mockUseMyNextMatch.mockReturnValue({
      isLoading: false,
      hasTeamMembership: true,
      matches: [{ match: { id: 'm1' } }],
      myTeam: { id: 't-1' },
      isPreviousMatches: false,
      overdueMatches: [],
    });
    renderPage();
    const myMatches = screen.getByText('My Matches');
    const heroLoading = screen.getByText('Loading hero cards...');
    expect(
      myMatches.compareDocumentPosition(heroLoading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const history = screen.getByText('League History');
    expect(screen.getByText('Offseason').nextElementSibling).toBe(history);
    expect(history.closest('.hidden')).toBeNull();
  });

  it('shows loading and success states for weekly recap', () => {
    mockUseWeeklyRecap.mockReturnValue({ data: null, isLoading: true });
    renderPage();
    expect(screen.getByText('Loading recap...')).toBeInTheDocument();

    mockUseWeeklyRecap.mockReturnValue({ data: { hasData: true }, isLoading: false });
    renderPage();
    expect(screen.getByText('Weekly Recap')).toBeInTheDocument();
  });

  // hasData counts upsets and hot streaks only, so a week whose only news is a
  // power-score mover used to lose the whole card — and the movers fetched for
  // it — even though WeeklyRecapCard renders a movers-only week quite happily.
  describe('a week with movers but no upsets or streaks', () => {
    const mover = (teamId: string, delta: number) => ({
      teamId,
      teamName: `Team ${teamId}`,
      division: 'Competitive',
      logoUrl: undefined,
      currentScore: 53.8,
      previousScore: 53.8 - delta,
      delta,
      percentChange: 0,
      currentWeek: 7,
      previousWeek: 6,
    });

    /** The page asks for risers ('up') and the single faller ('down') separately. */
    const withTrends = (up: ReturnType<typeof mover>[], down: ReturnType<typeof mover>[]) => {
      mockUseWeeklyPowerScoreTrends.mockImplementation((direction: string) => ({
        data: { trends: direction === 'down' ? down : up, latestWeek: 5 },
        isLoading: false,
      }));
    };

    it('still shows the recap when a riser below Team of the Week clears the threshold', () => {
      mockUseWeeklyRecap.mockReturnValue({ data: { hasData: false }, isLoading: false });
      // trends[0] is Team of the Week's; the recap starts at the second.
      withTrends([mover('a', 2.1), mover('b', 0.6)], []);

      renderPage();

      expect(screen.getByText('Weekly Recap')).toBeInTheDocument();
    });

    it("shows this week's published edition instead of the live card", () => {
      mockUseWeeklyRecap.mockReturnValue({
        data: { hasData: true, weekNumber: 6 },
        isLoading: false,
      });
      withTrends([mover('a', 2.1)], []);
      mockUsePublishedRecapEdition.mockReturnValue({
        data: {
          edition: { id: 'e-1', status: 'published', season_id: 's-1', week_number: 6 },
          version: { id: 'v-1', headline: 'Corn Stars stay top', caption: 'Week 6 recap.' },
          facts: { seasonSlug: 'fall-2026', weekNumber: 6 },
        },
        isLoading: false,
      });

      renderPage();

      expect(screen.getByText('Corn Stars stay top')).toBeInTheDocument();
      expect(screen.getByText('Read the full recap')).toBeInTheDocument();
      // The live card must not also be drawn — one recap on the page, not two.
      expect(screen.queryByText('Weekly Recap')).not.toBeInTheDocument();
    });

    // This fallback is the rollback path: unpublishing an edition has to give
    // the page its old behaviour back, not an empty space.
    it('falls back to the live card when nothing is published', () => {
      mockUseWeeklyRecap.mockReturnValue({ data: { hasData: true }, isLoading: false });
      withTrends([mover('a', 2.1)], []);
      mockUsePublishedRecapEdition.mockReturnValue({ data: null, isLoading: false });

      renderPage();

      expect(screen.getByText('Weekly Recap')).toBeInTheDocument();
    });

    it('still shows the recap when only the faller clears the threshold', () => {
      mockUseWeeklyRecap.mockReturnValue({ data: { hasData: false }, isLoading: false });
      withTrends([mover('a', 2.1)], [mover('z', -0.8)]);

      renderPage();

      expect(screen.getByText('Weekly Recap')).toBeInTheDocument();
    });

    // The faller can decide whether the card shows at all, so the skeleton has
    // to wait for it too. Waiting on the risers alone let the block vanish while
    // the faller was still loading, then pop back in once it arrived.
    it('holds the skeleton while the faller is still loading', () => {
      mockUseWeeklyRecap.mockReturnValue({ data: { hasData: false }, isLoading: false });
      mockUseWeeklyPowerScoreTrends.mockImplementation((direction: string) =>
        direction === 'down'
          ? { data: undefined, isLoading: true }
          : { data: { trends: [mover('a', 2.1)], latestWeek: 5 }, isLoading: false }
      );

      renderPage();

      expect(screen.getByText('Loading recap...')).toBeInTheDocument();
    });

    it('leaves the recap out when every mover would round to zero', () => {
      mockUseWeeklyRecap.mockReturnValue({ data: { hasData: false }, isLoading: false });
      withTrends([mover('a', 2.1), mover('b', 0.02)], [mover('z', -0.01)]);

      renderPage();

      expect(screen.queryByText('Weekly Recap')).not.toBeInTheDocument();
    });
  });
  // A section whose query failed used to vanish. Each one now shows a card that
  // names it and retries only that query.
  describe('sections that fail to load', () => {
    // A dropped refresh on league night used to swap good cards for an error,
    // or draw the error beside them. Now they stay, with no message.
    it('keeps the hero cards, Team of the Week, the recap and Top Teams when a refresh fails', async () => {
      const failedRefresh = {
        isLoading: false,
        isError: true,
        error: new Error('x'),
        refetch: vi.fn(),
      };
      mockUseHeroCards.mockReturnValue({ data: [{ id: 'h-1' }], ...failedRefresh });
      mockUseWeeklyPowerScoreTrends.mockReturnValue({
        data: {
          trends: [
            {
              teamId: 'a',
              teamName: 'Team a',
              division: 'Competitive',
              currentScore: 55,
              previousScore: 52.9,
              delta: 2.1,
              percentChange: 4,
              currentWeek: 7,
              previousWeek: 6,
            },
          ],
          latestWeek: 7,
        },
        ...failedRefresh,
      });
      mockUseWeeklyRecap.mockReturnValue({ data: { hasData: true }, ...failedRefresh });
      mockUseTeams.mockReturnValue({
        teams: [{ id: 't-1', power_score: 80 }],
        isLoading: false,
        error: new Error('x'),
        fetchTeams: vi.fn(),
      });

      renderPage();

      expect(await screen.findByText('Hero Card')).toBeInTheDocument();
      expect(screen.getByText('Team Of Week')).toBeInTheDocument();
      expect(screen.getByText('Weekly Recap')).toBeInTheDocument();
      expect(await screen.findByText('Top Teams Loaded')).toBeInTheDocument();
      expect(screen.queryByText(/couldn’t load/u)).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    // A week with no announcements is an empty list, which is data: a failed
    // refresh after it used to say "League announcements couldn’t load."
    it('says nothing when a refresh fails after an empty list of hero cards', () => {
      mockUseHeroCards.mockReturnValue({
        data: [],
        isLoading: false,
        isError: true,
        error: new Error('Failed to fetch'),
        refetch: vi.fn(),
      });
      renderPage();

      expect(screen.queryByText('League announcements couldn’t load.')).not.toBeInTheDocument();
      expect(screen.queryByText('Hero Card')).not.toBeInTheDocument();
    });

    it('lets the visitor retry the hero cards', () => {
      const refetch = vi.fn();
      mockUseHeroCards.mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
        error: new Error('boom'),
        refetch,
      });
      renderPage();

      expect(screen.getByText('League announcements couldn’t load.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('lets the visitor retry Team of the Week', () => {
      const refetch = vi.fn();
      mockUseWeeklyPowerScoreTrends.mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
        error: new Error('boom'),
        refetch,
      });
      renderPage();

      expect(screen.getByText('Team of the Week couldn’t load.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('lets the visitor retry the weekly recap when nothing is published', () => {
      const refetchRecap = vi.fn();
      mockUseWeeklyRecap.mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
        error: new Error('boom'),
        refetch: refetchRecap,
      });
      renderPage();

      expect(screen.getByText('Weekly recap couldn’t load.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      expect(refetchRecap).toHaveBeenCalledTimes(1);
    });

    it('lets a member retry their matches instead of hiding the card', () => {
      const refetch = vi.fn();
      mockUseMyNextMatch.mockReturnValue({
        isLoading: false,
        hasTeamMembership: true,
        matches: [],
        overdueMatches: [],
        myTeam: { id: 't-1' },
        isPreviousMatches: false,
        isError: true,
        refetch,
      });
      renderPage();

      expect(screen.getByText('Your matches couldn’t load.')).toBeInTheDocument();
      expect(screen.queryByText('My Matches')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('keeps the matches it already has when a refresh fails', () => {
      mockUseMyNextMatch.mockReturnValue({
        isLoading: false,
        hasTeamMembership: true,
        matches: [{ match: { id: 'm1' } }],
        overdueMatches: [],
        myTeam: { id: 't-1' },
        isPreviousMatches: false,
        isError: true,
        refetch: vi.fn(),
      });
      renderPage();

      expect(screen.getByText('My Matches')).toBeInTheDocument();
      expect(screen.queryByText('Your matches couldn’t load.')).not.toBeInTheDocument();
    });

    it('still shows nothing for a team with no matches in a live season', () => {
      mockUseMyNextMatch.mockReturnValue({
        isLoading: false,
        hasTeamMembership: true,
        matches: [],
        overdueMatches: [],
        myTeam: { id: 't-1' },
        isPreviousMatches: false,
        isOffSeason: false,
        isError: false,
        refetch: vi.fn(),
      });
      renderPage();

      expect(screen.queryByText('My Matches')).not.toBeInTheDocument();
      expect(screen.queryByText(/Off-season line/)).not.toBeInTheDocument();
      expect(screen.queryByText('Your matches couldn’t load.')).not.toBeInTheDocument();
    });

    const renderNoActiveSeason = (playoffs: Record<string, unknown>) => {
      mockUsePlayoffActiveSeason.mockReturnValue({ isLoadingError: false, ...playoffs });
      mockUseMyNextMatch.mockReturnValue({
        isLoading: false,
        hasTeamMembership: true,
        matches: [],
        overdueMatches: [],
        myTeam: { id: 't-1', name: 'Rail Riders', logoUrl: null },
        isPreviousMatches: false,
        isOffSeason: true,
        isError: false,
        refetch: vi.fn(),
      });
      renderPage();
    };

    it('shows one off-season line to the career when there is no active season', () => {
      renderNoActiveSeason({ data: null });

      expect(screen.getByText('Off-season line for Rail Riders')).toBeInTheDocument();
      expect(screen.queryByText('My Matches')).not.toBeInTheDocument();
    });

    it('shows the playoff run, not the career, while the playoffs are on', async () => {
      renderNoActiveSeason({ data: { id: 'season-9' } });

      expect(await screen.findByText('Playoff run in season-9')).toBeInTheDocument();
      expect(screen.queryByText(/Off-season line/)).not.toBeInTheDocument();
    });

    it('does not say off-season while it does not know about the playoffs', () => {
      renderNoActiveSeason({ data: undefined });
      expect(screen.queryByText(/Off-season line/)).not.toBeInTheDocument();
    });

    it('says a failed load when the playoffs could not be read', () => {
      renderNoActiveSeason({ data: undefined, isLoadingError: true });
      expect(screen.getByText('Your matches couldn’t load.')).toBeInTheDocument();
      expect(screen.queryByText(/Off-season line/)).not.toBeInTheDocument();
    });

    it('says a failed load, not the off-season, when the read failed', () => {
      mockUseMyNextMatch.mockReturnValue({
        isLoading: false,
        hasTeamMembership: true,
        matches: [],
        overdueMatches: [],
        myTeam: { id: 't-1', name: 'Rail Riders', logoUrl: null },
        isPreviousMatches: false,
        isOffSeason: false,
        isError: true,
        refetch: vi.fn(),
      });
      renderPage();

      expect(screen.getByText('Your matches couldn’t load.')).toBeInTheDocument();
      expect(screen.queryByText(/Off-season line/)).not.toBeInTheDocument();
    });
  });

  it('shows the participation card when confirmation is open', async () => {
    mockUseConfirmationSeason.mockReturnValue({ data: { id: 's-1' } });
    renderPage();

    expect(await screen.findByText('Participation Card')).toBeInTheDocument();
  });

  it('shows the pending scores card when scores are waiting', () => {
    mockUsePendingScoresMatches.mockReturnValue({ matches: [{ id: 'm-1' }], isLoading: false });
    renderPage();

    expect(screen.getByText('Pending Scores')).toBeInTheDocument();
  });

  // src/styles/base.css shows the install button only when this mark is on the page.
  it('marks itself as the Home page for the install button', () => {
    const { container } = renderPage();

    expect(container.querySelectorAll('[data-page="home"]')).toHaveLength(1);
  });
});
