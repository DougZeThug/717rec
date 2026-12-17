import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mockIsMobile = false;
let mockWeeklyData:
  | {
      hasData: boolean;
      trends: Array<{
        teamId: string;
        teamName: string;
        division: string;
        currentScore: number;
        delta: number;
        currentWeek?: number;
        previousWeek?: number;
        logoUrl?: string | null;
      }>;
    }
  | undefined;
let mockWeeklyLoading = false;
let mockSeasonalData:
  | Array<{
      teamId: string;
      teamName: string;
      division: string;
      currentScore: number;
      delta: number;
      logoUrl?: string | null;
    }>
  | undefined;
let mockSeasonalLoading = false;

vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => mockIsMobile,
}));

const mockTheme = vi.hoisted(() => ({ resolvedTheme: 'light' }));

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: mockTheme.resolvedTheme }),
}));

const mockScrollTo = vi.hoisted(() => vi.fn());
// The carousel. `api: false` is the first render, before Embla has mounted.
// `onSelect` keeps the handler StatsCharts gives Embla, so a test can swipe.
const carousel = vi.hoisted(() => ({
  api: true,
  snap: 0,
  onSelect: undefined as (() => void) | undefined,
}));

vi.mock('embla-carousel-react', () => ({
  default: () => [
    vi.fn(),
    carousel.api
      ? {
          on: (_event: string, handler: () => void) => {
            carousel.onSelect = handler;
          },
          off: vi.fn(),
          selectedScrollSnap: () => carousel.snap,
          scrollTo: mockScrollTo,
        }
      : undefined,
  ],
}));

vi.mock('../WinLossChart', () => ({
  default: ({
    data,
    chartLimit,
    isMobile,
  }: {
    data: Array<{ name: string; wins: number; losses: number }>;
    chartLimit: number;
    isMobile: boolean;
  }) => (
    <div data-testid="win-loss-chart" data-limit={chartLimit} data-mobile={String(isMobile)}>
      {data.map((item) => (
        <span key={item.name}>{`${item.name} ${item.wins}-${item.losses}`}</span>
      ))}
    </div>
  ),
}));

vi.mock('../PowerScoreChart', () => ({
  default: ({ data }: { data: Array<{ name: string; powerScore: number }> }) => (
    <div data-testid="power-score-chart">
      {data.map((item) => (
        <span key={item.name}>{`${item.name} ${item.powerScore}`}</span>
      ))}
    </div>
  ),
}));

vi.mock('@/hooks/useWeeklyPowerScoreTrends', () => ({
  useWeeklyPowerScoreTrends: vi.fn(() => ({ data: mockWeeklyData, isLoading: mockWeeklyLoading })),
}));

vi.mock('@/hooks/usePowerScoreTrends', () => ({
  usePowerScoreTrends: vi.fn(() => ({ data: mockSeasonalData, isLoading: mockSeasonalLoading })),
}));

import { usePowerScoreTrends } from '@/hooks/usePowerScoreTrends';
import { useWeeklyPowerScoreTrends } from '@/hooks/useWeeklyPowerScoreTrends';
import { Ranking } from '@/types';

import StatsCharts from '../StatsCharts';

const ranking = (overrides: Partial<Ranking>): Ranking => ({
  teamId: 'team',
  teamName: 'Team',
  wins: 0,
  losses: 0,
  winPercentage: 0,
  gamesWon: 0,
  gamesLost: 0,
  gameWinPercentage: 0,
  sos: 0,
  powerScore: 0,
  headToHead: {},
  closeMatchLosses: 0,
  ...overrides,
});

const rankings: Ranking[] = [
  ranking({
    teamId: 'alpha',
    teamName: 'Alpha Aces',
    wins: 8,
    losses: 1,
    winPercentage: 0.889,
    powerScore: 91.2,
  }),
  ranking({
    teamId: 'beta',
    teamName: 'Beta Bears',
    wins: 6,
    losses: 3,
    winPercentage: 0.667,
    powerScore: 77.4,
  }),
];

const openCharts = async () => {
  render(<StatsCharts rankings={rankings} chartLimit={mockIsMobile ? 5 : 8} />);
  await userEvent.click(screen.getByText('Performance Charts'));
};

describe('StatsCharts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsMobile = false;
    mockTheme.resolvedTheme = 'light';
    carousel.api = true;
    carousel.snap = 0;
    carousel.onSelect = undefined;
    mockWeeklyLoading = false;
    mockSeasonalLoading = false;
    mockWeeklyData = {
      hasData: true,
      trends: [
        {
          teamId: 'alpha',
          teamName: 'Alpha Aces',
          division: 'Premier',
          currentScore: 91.2,
          delta: 4.5,
          currentWeek: 4,
          previousWeek: 3,
        },
      ],
    };
    mockSeasonalData = [
      {
        teamId: 'beta',
        teamName: 'Beta Bears',
        division: 'Classic',
        currentScore: 77.4,
        delta: -2.1,
      },
    ];
  });

  it('shows desktop chart cards with ranking-derived win/loss and power-score data', async () => {
    await openCharts();

    // The heading stands alone: the generic subtitle line was cut.
    expect(
      screen.queryByText('Visual breakdown of team performance metrics')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('win-loss-chart')).toHaveAttribute('data-limit', '8');
    expect(screen.getByTestId('win-loss-chart')).toHaveAttribute('data-mobile', 'false');
    expect(screen.getByText('Alpha Aces 8-1')).toBeInTheDocument();
    // PowerScoreChart is lazy. React 19 can hold its Suspense fallback for a
    // moment before it shows the chart, so wait for it.
    expect(await screen.findByText('Beta Bears 77.4')).toBeInTheDocument();
    expect(screen.getByText('Week 3 → Week 4 changes')).toBeInTheDocument();
    expect(screen.getByText((content) => content.includes('+4.5'))).toBeInTheDocument();
  });

  // The h2 wraps the button. A heading inside a button is not announced as a
  // heading, so screen-reader users could not jump to this section.
  it('puts the title in an h2 that wraps the collapse button', () => {
    render(<StatsCharts rankings={rankings} chartLimit={8} />);

    const heading = screen.getByRole('heading', { level: 2, name: 'Performance Charts' });
    const button = screen.getByRole('button', { name: 'Performance Charts' });
    expect(heading).toContainElement(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
  });

  // The phone header is about 41px tall: the trigger grows its tap area to 44px.
  it('gives the collapsible header a 44px tap area', async () => {
    mockIsMobile = true;
    await openCharts();

    expect(screen.getByText('Performance Charts').closest('button')).toHaveClass('hit-area-44');
  });

  it('uses mobile carousel rendering with dot labels and a smaller chart limit', async () => {
    mockIsMobile = true;
    await openCharts();

    expect(
      screen.queryByText('Visual breakdown of team performance metrics')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('win-loss-chart')).toHaveAttribute('data-limit', '5');
    expect(screen.getByTestId('win-loss-chart')).toHaveAttribute('data-mobile', 'true');
    expect(screen.getByRole('button', { name: 'Win-Loss' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Power Score' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trends' })).toBeInTheDocument();
  });

  it('scrolls the mobile carousel to the chart whose dot is tapped', async () => {
    mockIsMobile = true;
    await openCharts();

    await userEvent.click(screen.getByRole('button', { name: 'Trends' }));
    expect(mockScrollTo).toHaveBeenCalledWith(2);
  });

  // Each chart button says whether its chart is showing, and on paper it is a
  // square chip (paper.css reads aria-pressed to keep the showing one filled).
  it('marks the chart that is showing as pressed', async () => {
    mockIsMobile = true;
    await openCharts();

    expect(screen.getByRole('button', { name: 'Win-Loss', pressed: true })).toHaveClass(
      'paper-chip',
      'bg-primary'
    );
    for (const name of ['Power Score', 'Trends']) {
      expect(screen.getByRole('button', { name, pressed: false })).toHaveClass('paper-chip');
    }
  });

  it('moves the pressed chart button when the carousel is swiped', async () => {
    mockIsMobile = true;
    await openCharts();

    carousel.snap = 2;
    act(() => carousel.onSelect?.());

    expect(screen.getByRole('button', { name: 'Trends', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Win-Loss', pressed: false })).toBeInTheDocument();
  });

  it('shows the first chart as pressed before the carousel has mounted', async () => {
    mockIsMobile = true;
    carousel.api = false;
    await openCharts();

    expect(screen.getByRole('button', { name: 'Win-Loss', pressed: true })).toBeInTheDocument();
  });

  it.each([
    ['light', 'paper-panel-head', 'bg-muted/40'],
    ['dark', 'paper-panel-head', 'from-gray-800/90'],
  ])('draws the chart header for the %s theme', async (theme, edge, fill) => {
    mockTheme.resolvedTheme = theme;
    await openCharts();

    const header = screen.getByText('Performance Charts').closest('.cursor-pointer');
    expect(header).toHaveClass(edge, fill);
  });

  it('shows loading and weekly empty states from mocked trend hooks', async () => {
    mockWeeklyLoading = true;
    await openCharts();

    expect(screen.getByText('Loading trends...')).toBeInTheDocument();
    expect(useWeeklyPowerScoreTrends).toHaveBeenCalledWith('up', 10);
    expect(usePowerScoreTrends).toHaveBeenCalledWith('up', 10);
  });

  it('shows the no-snapshots empty state when weekly trend data is absent', async () => {
    mockWeeklyData = { hasData: false, trends: [] };
    await openCharts();

    expect(screen.getByText('No weekly snapshots captured yet.')).toBeInTheDocument();
    expect(
      screen.getByText('Snapshots are captured every Thursday at 11pm EST.')
    ).toBeInTheDocument();
  });

  it('switches direction and seasonal view using trend controls', async () => {
    await openCharts();

    await userEvent.click(screen.getByRole('button', { name: /seasonal/i }));
    expect(screen.getByText('Season-over-season performance changes')).toBeInTheDocument();
    expect(screen.getByText((content) => content.includes('-2.1'))).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /trending down/i }));
    expect(usePowerScoreTrends).toHaveBeenLastCalledWith('down', 10);
    expect(useWeeklyPowerScoreTrends).toHaveBeenLastCalledWith('down', 10);
  });
});
