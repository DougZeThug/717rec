import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The real season queries and standings block: only the services are fake, so a
// failed read starts again when a new reader mounts, as it does on the page.
const reads = vi.hoisted(() => ({ active: vi.fn(), playoffs: vi.fn(), rankings: vi.fn() }));
vi.mock('@/services/seasons/SeasonQueryService', () => ({
  SeasonQueryService: {
    fetchActiveSeason: reads.active,
    fetchPlayoffActiveSeason: reads.playoffs,
    fetchHistoricalSeasons: () => Promise.resolve([]),
  },
}));
vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: () => ({ data: [{ id: 'alpha' }], isLoading: false, error: null }),
}));
vi.mock('@/hooks/useTeamRankings', () => ({
  useTeamRankings: () => ({ rankings: reads.rankings(), isLoading: false, refetch: vi.fn() }),
}));
vi.mock('@/hooks/useCareerRankings', () => ({ useCareerRankings: () => ({ data: undefined }) }));
vi.mock('@/hooks/useTeamMembership', () => ({ useTeamMembership: () => ({ membership: null }) }));
vi.mock('../RankingsDesktopView', () => ({ default: () => <div data-testid="table" /> }));
vi.mock('../containers/StatsPageHeader', () => ({ default: () => <h1>Standings</h1> }));
vi.mock('../containers/LoadingStateContainer', () => ({
  default: () => <div data-testid="page-skeleton" />,
}));
vi.mock('../containers/StatsChartsSection', () => ({ default: () => null }));
vi.mock('../career/AllTeamsCareerPowerScoreChart', () => ({
  AllTeamsCareerPowerScoreChart: () => null,
}));
vi.mock('../career/CareerRankingsSection', () => ({
  default: () => <div data-testid="career-table" />,
}));

import StatsContainer from '../containers/StatsContainer';

const never = () => new Promise(() => undefined);

const team = (wins: number) => ({
  teamId: 'alpha',
  teamName: 'Alpha Aces',
  divisionName: 'Competitive',
  wins,
  losses: 0,
  gamesWon: wins * 2,
  gamesLost: 0,
  powerScore: wins ? 70 : null,
});

const renderPage = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('StatsContainer before the first game', () => {
  beforeEach(() => {
    reads.rankings.mockReturnValue([team(0)]);
    reads.active.mockReset().mockResolvedValue(null);
    reads.playoffs.mockReset().mockResolvedValue(null);
  });

  // The block used to draw a tall frame first, then a short notice, and the
  // career table under it jumped up.
  it.each([
    ['active season', reads.active],
    ['playoffs', reads.playoffs],
  ])('keeps the page skeleton while the %s read is in flight', async (_read, read) => {
    read.mockImplementation(never);
    renderPage();
    await vi.waitFor(() => expect(read).toHaveBeenCalled());

    expect(screen.getByTestId('page-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('career-table')).not.toBeInTheDocument();
  });

  it('shows the playoffs notice once the playoffs read answers', async () => {
    reads.playoffs.mockResolvedValue({ id: 'fall' });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Playoffs are on' })).toBeInTheDocument();
    expect(screen.getByTestId('career-table')).toBeInTheDocument();
    expect(screen.queryByTestId('page-skeleton')).not.toBeInTheDocument();
  });

  // The block mounts and asks again. The second try never answers here: the
  // page must stay as it is, not go back to the skeleton.
  it.each([
    ['active season', reads.active],
    ['playoffs', reads.playoffs],
  ])('says "No games yet" and stays there when the %s read failed', async (_read, read) => {
    read.mockRejectedValueOnce(new Error('down')).mockImplementation(never);
    renderPage();

    expect(await screen.findByText('No games yet')).toBeInTheDocument();
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    expect(screen.getByText('No games yet')).toBeInTheDocument();
    expect(screen.getByTestId('career-table')).toBeInTheDocument();
    expect(screen.queryByTestId('page-skeleton')).not.toBeInTheDocument();
  });

  it('never waits for the season once a team has played', () => {
    reads.rankings.mockReturnValue([team(1)]);
    reads.active.mockImplementation(never);
    renderPage();

    expect(screen.getByTestId('table')).toBeInTheDocument();
    expect(screen.queryByTestId('page-skeleton')).not.toBeInTheDocument();
  });
});
