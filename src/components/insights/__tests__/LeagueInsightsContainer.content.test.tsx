import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LeagueInsightsData } from '@/hooks/useLeagueInsights';

const mockUseLeagueInsights = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useLeagueInsights', () => ({
  useLeagueInsights: () => mockUseLeagueInsights(),
}));
const mockUseInsightsLead = vi.fn();
vi.mock('@/hooks/useInsightsLead', () => ({
  useInsightsLead: (ids: string[]) => mockUseInsightsLead(ids),
}));
vi.mock('@/hooks/scheduling/useSeasonPhase', () => ({
  useSeasonPhase: () => ({ phase: 'season', nextStart: null, isLoading: false }),
}));
// The cards have their own tests; here only the page layout matters.
vi.mock('../LeagueOverviewCards', () => ({ default: () => <div>overview cards</div> }));
vi.mock('../DivisionStrengthChart', () => ({
  default: ({ divisions }: { divisions: { division: string }[] }) => (
    <div>division chart: {divisions.map((d) => d.division).join(', ')}</div>
  ),
}));
vi.mock('../LeagueParityCard', () => ({
  default: ({ totalTeams }: { totalTeams: number }) => (
    <div>parity card for {totalTeams} teams</div>
  ),
}));
vi.mock('../DivisionMatchupsCard', () => ({ default: () => <div>division matchups</div> }));
vi.mock('../TopPerformersSection', () => ({ default: () => <div>top performers</div> }));

import LeagueInsightsContainer from '../LeagueInsightsContainer';

const data: LeagueInsightsData = {
  overview: {
    totalTeams: 12,
    decidedMatches: 40,
    avgPowerScore: 50,
    avgWinPct: 50,
    medianPowerScore: 50,
  },
  divisionStrength: [
    { division: 'Gold', avgPowerScore: 55, teamCount: 6, avgWinPct: 52, avgSos: 0.5 },
  ],
  parity: {
    standardDeviation: 5,
    parityIndex: 80,
    topBottomGap: 20,
    closeTeams: 6,
    ratedTeams: 8,
  },
  topPerformers: [],
  activeTeamIds: ['t1', 't2'],
  isLoading: false,
  error: null,
  refetch: vi.fn(),
};

describe('LeagueInsightsContainer content', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseInsightsLead.mockReturnValue({ split: null, isLoading: false });
  });

  it('lays out the heading, overview, charts row, matchups and top performers', async () => {
    mockUseLeagueInsights.mockReturnValue(data);
    render(<LeagueInsightsContainer />);

    expect(screen.getByRole('heading', { level: 1, name: 'League Insights' })).toBeInTheDocument();
    expect(screen.getByText('overview cards')).toBeInTheDocument();
    expect(await screen.findByText('division chart: Gold')).toBeInTheDocument();
    expect(screen.getByText('parity card for 12 teams')).toBeInTheDocument();
    expect(screen.getByText('division matchups')).toBeInTheDocument();
    expect(screen.getByText('top performers')).toBeInTheDocument();
  });

  it('starts with one story and its link, and puts the totals last', () => {
    mockUseLeagueInsights.mockReturnValue(data);
    const side = (teamId: string, teamName: string, regular: number, playoffs: number) => ({
      team: { teamId, teamName, hasPage: true, logoUrl: null },
      regular,
      playoffs,
    });
    mockUseInsightsLead.mockReturnValue({
      split: {
        headline: '7 wins each. Quarry Owls won 3 of the 4 playoff matches.',
        matches: 14,
        meetings: 14,
        ties: { regular: 0, playoffs: 0 },
        regularLeader: side('t1', 'Harbor Hawks', 6, 1),
        playoffLeader: side('t2', 'Quarry Owls', 4, 3),
        meeting: { kind: 'week', week: 8 },
      },
      isLoading: false,
    });
    render(
      <MemoryRouter>
        <LeagueInsightsContainer />
      </MemoryRouter>
    );
    expect(mockUseInsightsLead).toHaveBeenCalledWith(['t1', 't2']);

    const lead = screen.getByRole('region', { name: /7 wins each/ });
    expect(within(lead).getByText(/^Regular season: Harbor Hawks 6, Quarry Owls 4/)).toBeVisible();
    expect(within(lead).getByText(/^Playoffs: Harbor Hawks 1, Quarry Owls 3/)).toBeVisible();
    expect(within(lead).getAllByRole('link')).toHaveLength(1);
    expect(within(lead).getByRole('link', { name: /See the 14 matches/ })).toHaveAttribute(
      'href',
      // Compare with the match list open: one tap to the evidence.
      '/compare?team1=t1&team2=t2&matches=all'
    );
    const totals = screen.getByText('overview cards');
    for (const earlier of [lead, screen.getByText('top performers')]) {
      expect(
        earlier.compareDocumentPosition(totals) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
  });

  it('waits for the story, so it never pushes a chart down', () => {
    mockUseLeagueInsights.mockReturnValue(data);
    mockUseInsightsLead.mockReturnValue({ split: null, isLoading: true });
    render(<LeagueInsightsContainer />);
    expect(screen.getByText('Crunching the numbers...')).toBeInTheDocument();
    expect(screen.queryByText('overview cards')).not.toBeInTheDocument();
  });

  it('leaves the parity card out when there are no parity numbers yet', async () => {
    mockUseLeagueInsights.mockReturnValue({ ...data, parity: null });
    render(<LeagueInsightsContainer />);

    expect(await screen.findByText('division chart: Gold')).toBeInTheDocument();
    expect(screen.queryByText(/parity card/)).not.toBeInTheDocument();
  });

  // On paper the title is the poster page title with no bulb in front, and
  // the cards sit straight on the page (no grey box).
  it('prints the paper page title and no grey box', () => {
    mockUseLeagueInsights.mockReturnValue(data);
    const { container } = render(<LeagueInsightsContainer />);

    const title = screen.getByRole('heading', { level: 1, name: 'League Insights' });
    const head = title.closest('.paper-page-title');
    expect(head).toHaveClass('paper-fit');
    expect(head?.querySelector('svg')).toBeNull();
    expect(container.firstElementChild).not.toHaveClass('bg-muted');
    expect(container.firstElementChild).not.toHaveClass('bg-transparent');
  });
});
