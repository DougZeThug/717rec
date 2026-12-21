import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mockTeamsQuery = {
  data: [] as { id: string; name: string }[] | undefined,
  isLoading: false,
  error: null as Error | null,
};
let mockRankingsResult = {
  rankings: [] as Array<{ teamId: string; teamName: string; [key: string]: unknown }>,
  isLoading: false,
  refetch: vi.fn(() => Promise.resolve()),
};
let mockMembership: { is_approved: boolean; team_id: string } | null = null;
let mockOnline = true;

vi.mock('@/hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => mockOnline,
}));

vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: () => mockTeamsQuery,
}));

const careerAsks: Array<{ enabled?: boolean } | undefined> = [];
vi.mock('@/hooks/useCareerRankings', () => ({
  useCareerRankings: (options?: { enabled?: boolean }) => {
    careerAsks.push(options);
    return { data: undefined, isLoading: false, error: null, isError: false, refetch: vi.fn() };
  },
}));

vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => ({ data: null }),
}));
vi.mock('@/hooks/useTeamRankings', () => ({
  useTeamRankings: vi.fn(() => mockRankingsResult),
}));

vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => ({ membership: mockMembership }),
}));

vi.mock('../FullRankings', () => ({
  default: ({
    rankings,
    myTeamId,
  }: {
    rankings: Array<{ teamId: string; teamName: string }>;
    myTeamId?: string | null;
  }) => (
    <div data-testid="full-rankings" data-count={rankings.length} data-my-team={myTeamId ?? ''}>
      {rankings.map((ranking) => (
        <span key={ranking.teamId}>{ranking.teamName}</span>
      ))}
    </div>
  ),
}));

vi.mock('../containers/StatsPageHeader', () => ({
  default: ({
    refreshFailed,
    headingRef,
  }: {
    refreshFailed?: boolean;
    headingRef?: React.Ref<HTMLHeadingElement>;
  }) => (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        Standings
      </h1>
      <p>Refresh failed: {refreshFailed ? 'yes' : 'no'}</p>
    </>
  ),
}));

vi.mock('../StatsCharts', () => ({
  default: ({ rankings, chartLimit }: { rankings: unknown[]; chartLimit: number }) => (
    <div data-testid="stats-charts" data-count={rankings.length} data-chart-limit={chartLimit} />
  ),
}));

vi.mock('../career/AllTeamsCareerPowerScoreChart', () => ({
  AllTeamsCareerPowerScoreChart: () => <div data-testid="career-power-chart" />,
}));

vi.mock('../career/CareerRankingsSection', () => ({
  default: ({ defaultOpen }: { defaultOpen?: boolean }) => (
    <div data-testid="career-rankings-section" data-default-open={String(defaultOpen)} />
  ),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

import { useTeamRankings } from '@/hooks/useTeamRankings';

import StatsContainer from '../containers/StatsContainer';

const populatedRankings = [
  { teamId: 'alpha', teamName: 'Alpha Aces' },
  { teamId: 'beta', teamName: 'Beta Bears' },
];

describe('StatsContainer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTeamsQuery = { data: [], isLoading: false, error: null };
    mockRankingsResult = {
      rankings: [],
      isLoading: false,
      refetch: vi.fn(() => Promise.resolve()),
    };
    mockMembership = null;
    mockOnline = true;
  });

  it('renders loading skeletons when teams, matches, or rankings are loading', () => {
    mockTeamsQuery = { data: [], isLoading: true, error: null };

    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);

    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(5);
    expect(screen.queryByTestId('full-rankings')).not.toBeInTheDocument();
  });

  it('says the standings could not load, once, with one Try again', () => {
    mockTeamsQuery = { data: [], isLoading: false, error: new Error('Teams unavailable') };

    render(
      <StatsContainer
        matches={[]}
        isLoadingMatches={false}
        matchesError={new Error('Matches unavailable')}
      />
    );

    expect(screen.getAllByText('Standings couldn’t load.')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /try again/i })).toHaveLength(1);
    // One reason at most: online there is no second line, and no "refresh the page".
    expect(screen.queryByText(/refresh the page/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Something went wrong. Please try again.')).not.toBeInTheDocument();
    // The raw text stays out of the page.
    expect(screen.queryByText('Teams unavailable')).not.toBeInTheDocument();
    expect(screen.queryByText('Matches unavailable')).not.toBeInTheDocument();
    expect(screen.queryByTestId('full-rankings')).not.toBeInTheDocument();
  });

  // Offline on a first visit the reads pause: no error and not loading. The
  // page used to call that a league with no teams.
  it('says it is offline, not that the league has no teams, on a first visit with no signal', () => {
    mockOnline = false;
    mockTeamsQuery = { data: undefined, isLoading: false, error: null };

    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);

    expect(screen.getByText('Standings couldn’t load.')).toBeInTheDocument();
    expect(
      screen.getByText('You’re offline. Standings load when the signal returns.')
    ).toBeInTheDocument();
    expect(screen.queryByText('No teams available')).not.toBeInTheDocument();
    expect(screen.queryByText('No teams have been added yet.')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /try again/i })).toHaveLength(1);
  });

  it('calls useTeamRankings refetch (teams and matches) when Try again is clicked', () => {
    mockTeamsQuery = { data: [], isLoading: false, error: new Error('Teams unavailable') };

    render(
      <StatsContainer
        matches={[]}
        isLoadingMatches={false}
        matchesError={new Error('Matches unavailable')}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(mockRankingsResult.refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the box and its button during the retry, then puts focus on the page title', async () => {
    let finishRetry: () => void = () => undefined;
    mockRankingsResult.refetch = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishRetry = resolve;
        })
    );
    mockTeamsQuery = { data: undefined, isLoading: false, error: new Error('Teams unavailable') };
    const failed = { matches: [], isLoadingMatches: false, matchesError: new Error('down') };

    const { rerender } = render(<StatsContainer {...failed} />);
    const retry = screen.getByRole('button', { name: /try again/i });
    retry.focus();
    fireEvent.click(retry);

    // The reads start again: no error, loading. The box stays, not the skeleton.
    mockTeamsQuery = { data: undefined, isLoading: true, error: null };
    rerender(<StatsContainer matches={[]} isLoadingMatches matchesError={null} />);

    expect(screen.getByText('Standings couldn’t load.')).toBeInTheDocument();
    expect(screen.queryAllByTestId('skeleton')).toHaveLength(0);
    const busy = screen.getByRole('button', { name: /try again/i });
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    expect(busy).toHaveFocus();
    expect(busy.querySelector('svg')).toHaveClass('animate-spin');
    // A second press while busy does not start a second retry.
    fireEvent.click(busy);
    expect(mockRankingsResult.refetch).toHaveBeenCalledTimes(1);

    // The data arrives.
    mockTeamsQuery = { data: [{ id: 'alpha', name: 'Alpha Aces' }], isLoading: false, error: null };
    mockRankingsResult = { ...mockRankingsResult, rankings: populatedRankings };
    rerender(
      <StatsContainer
        matches={[]}
        isLoadingMatches={false}
        matchesError={null}
        matchesUpdatedAt={Date.now()}
      />
    );
    await act(async () => {
      finishRetry();
      await Promise.resolve();
    });

    expect(screen.queryByText('Standings couldn’t load.')).not.toBeInTheDocument();
    expect(screen.getByTestId('full-rankings')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Standings' })).toHaveFocus();
  });

  it('keeps the box with a live button when the retry fails too', async () => {
    mockTeamsQuery = { data: undefined, isLoading: false, error: new Error('Teams unavailable') };

    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /try again/i })).not.toHaveAttribute(
        'aria-disabled'
      )
    );
    expect(screen.getByText('Standings couldn’t load.')).toBeInTheDocument();
  });

  it.each([
    [
      'loading',
      () => {
        mockTeamsQuery = { data: [], isLoading: true, error: null };
      },
    ],
    [
      'failure',
      () => {
        mockTeamsQuery = { data: [], isLoading: false, error: new Error('down') };
      },
    ],
    [
      'data',
      () => {
        mockRankingsResult = { ...mockRankingsResult, rankings: populatedRankings };
      },
    ],
  ])('names the page with one "Standings" h1 in the %s state', (_state, arrange) => {
    arrange();

    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Standings' })).toBeInTheDocument();
  });

  // A refetch that fails after a good load keeps its data and sets the error
  // beside it. The teams poll every minute on league night, so one dropped poll
  // used to replace the whole table with the error screen.
  it('keeps the standings on screen when a refresh fails after a good load', () => {
    mockTeamsQuery = {
      data: [{ id: 'alpha', name: 'Alpha Aces' }],
      isLoading: false,
      error: new Error('Failed to fetch'),
    };
    mockRankingsResult = { rankings: populatedRankings, isLoading: false, refetch: vi.fn() };

    render(
      <StatsContainer
        matches={[]}
        isLoadingMatches={false}
        matchesError={null}
        matchesUpdatedAt={Date.now()}
      />
    );

    expect(screen.getByTestId('full-rankings')).toHaveAttribute('data-count', '2');
    expect(screen.queryByText('Standings couldn’t load.')).not.toBeInTheDocument();
    // The header's "Updated" line is told, so it can say the data is the last that loaded.
    expect(screen.getByText('Refresh failed: yes')).toBeInTheDocument();
  });

  it('keeps the standings when only the matches refresh failed', () => {
    mockTeamsQuery = { data: [{ id: 'alpha', name: 'Alpha Aces' }], isLoading: false, error: null };
    mockRankingsResult = { rankings: populatedRankings, isLoading: false, refetch: vi.fn() };

    render(
      <StatsContainer
        matches={[]}
        isLoadingMatches={false}
        matchesError={new Error('Failed to fetch')}
        matchesUpdatedAt={Date.now()}
      />
    );

    expect(screen.getByTestId('full-rankings')).toBeInTheDocument();
    expect(screen.getByText('Refresh failed: yes')).toBeInTheDocument();
  });

  it('renders an empty state when rankings are loaded but no teams are available', () => {
    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);

    expect(screen.getByText('No teams available')).toBeInTheDocument();
    expect(screen.getByText('No teams have been added yet.')).toBeInTheDocument();
  });

  it('renders rankings, charts, and career sections for populated rankings', async () => {
    mockRankingsResult = { rankings: populatedRankings, isLoading: false, refetch: vi.fn() };
    mockMembership = { is_approved: true, team_id: 'alpha' };

    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);

    expect(screen.getByTestId('full-rankings')).toHaveAttribute('data-count', '2');
    expect(screen.getByTestId('full-rankings')).toHaveAttribute('data-my-team', 'alpha');
    expect(screen.getByTestId('stats-charts')).toHaveAttribute('data-count', '2');
    await waitFor(() => expect(screen.getByTestId('career-power-chart')).toBeInTheDocument());
    expect(screen.getByTestId('career-rankings-section')).toHaveAttribute(
      'data-default-open',
      'false'
    );
  });

  // Off-season: every team 0-0 with no Power Score.
  const unplayed = (teamId: string, teamName: string) => ({
    teamId,
    teamName,
    wins: 0,
    losses: 0,
    gamesWon: 0,
    gamesLost: 0,
    powerScore: null,
  });

  it('hides the empty charts and opens Career Statistics when no team has played', async () => {
    mockRankingsResult = {
      rankings: [unplayed('alpha', 'Alpha Aces'), unplayed('beta', 'Beta Bears')],
      isLoading: false,
      refetch: vi.fn(),
    };

    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);

    expect(screen.getByTestId('full-rankings')).toHaveAttribute('data-count', '2');
    expect(screen.queryByTestId('stats-charts')).not.toBeInTheDocument();
    // Career Power Score Trends stays as it is.
    await waitFor(() => expect(screen.getByTestId('career-power-chart')).toBeInTheDocument());
    expect(screen.getByTestId('career-rankings-section')).toHaveAttribute(
      'data-default-open',
      'true'
    );
  });

  // Off-season the career rows are the first rows a reader sees. Their read
  // starts with the teams, before the page has drawn.
  it('starts the career read as soon as the teams say no team has played', () => {
    careerAsks.length = 0;
    mockTeamsQuery = {
      data: [
        {
          id: 'alpha',
          name: 'Alpha Aces',
          wins: 0,
          losses: 0,
          game_wins: 0,
          game_losses: 0,
          power_score: null,
        },
      ] as unknown as { id: string; name: string }[],
      isLoading: false,
      error: null,
    };
    // The rest of the page is still loading.
    mockRankingsResult = { rankings: [], isLoading: true, refetch: vi.fn() };

    render(<StatsContainer matches={[]} isLoadingMatches matchesError={null} />);

    expect(careerAsks.at(-1)).toEqual({ enabled: true });
  });

  it('holds the career read back in season', () => {
    careerAsks.length = 0;
    mockTeamsQuery = {
      data: [
        {
          id: 'alpha',
          name: 'Alpha Aces',
          wins: 3,
          losses: 1,
          game_wins: 7,
          game_losses: 3,
          power_score: 0.6,
        },
      ] as unknown as { id: string; name: string }[],
      isLoading: false,
      error: null,
    };

    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);

    expect(careerAsks.every((options) => options?.enabled === false)).toBe(true);
  });

  it('keeps the charts and a closed Career Statistics once one team has played', () => {
    mockRankingsResult = {
      rankings: [
        { ...unplayed('alpha', 'Alpha Aces'), wins: 1, gamesWon: 2, powerScore: 61 },
        unplayed('beta', 'Beta Bears'),
      ],
      isLoading: false,
      refetch: vi.fn(),
    };

    render(<StatsContainer matches={[]} isLoadingMatches={false} matchesError={null} />);

    expect(screen.getByTestId('stats-charts')).toBeInTheDocument();
    expect(screen.getByTestId('career-rankings-section')).toHaveAttribute(
      'data-default-open',
      'false'
    );
  });

  it('passes teams and matches into useTeamRankings and withholds unapproved membership team id', () => {
    const teams = [{ id: 'team-1', name: 'Team One' }];
    const matches = [{ id: 'match-1' }];
    mockTeamsQuery = { data: teams, isLoading: false, error: null };
    mockRankingsResult = { rankings: populatedRankings, isLoading: false, refetch: vi.fn() };
    mockMembership = { is_approved: false, team_id: 'alpha' };

    render(
      <StatsContainer matches={matches as never} isLoadingMatches={false} matchesError={null} />
    );

    expect(useTeamRankings).toHaveBeenCalledWith(teams, matches);
    expect(screen.getByTestId('full-rankings')).toHaveAttribute('data-my-team', '');
  });
});
