import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'light' }),
}));

vi.mock('../desktop/DivisionRankingsSection', () => ({
  default: ({
    divisionName,
    rankings,
    showUnified,
    isLight,
  }: {
    divisionName: string;
    rankings: { teamId: string }[];
    showUnified?: boolean;
    isLight?: boolean;
  }) => (
    <div
      data-testid={`division-${divisionName}`}
      data-count={rankings.length}
      data-unified={String(showUnified)}
      data-light={String(isLight)}
    />
  ),
}));

import { Ranking } from '@/types';

import RankingsDesktopView from '../RankingsDesktopView';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const makeRanking = (teamId: string, divisionName?: string): Ranking => ({
  teamId,
  teamName: `Team ${teamId}`,
  wins: 1,
  losses: 1,
  winPercentage: 0.5,
  gamesWon: 2,
  gamesLost: 2,
  gameWinPercentage: 0.5,
  sos: 0.5,
  powerScore: 50,
  divisionName,
  headToHead: {},
  closeMatchLosses: 0,
});

const defaultProps = {
  expandedTeam: null,
  toggleExpand: vi.fn(),
  sortOptions: { field: 'powerScore' as const, direction: 'desc' as const },
  onSortChange: vi.fn(),
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('RankingsDesktopView', () => {
  it('renders one section per division', () => {
    render(
      <RankingsDesktopView
        rankings={[
          makeRanking('a', 'Competitive'),
          makeRanking('b', 'Recreational'),
          makeRanking('c', 'Competitive'),
        ]}
        {...defaultProps}
      />
    );

    expect(screen.getByTestId('division-Competitive')).toHaveAttribute('data-count', '2');
    expect(screen.getByTestId('division-Recreational')).toHaveAttribute('data-count', '1');
  });

  // Partly started season: a division with no games is one line, not a box.
  it('collapses a division with no games into the ruled line below the tables', () => {
    const unplayed = (teamId: string): Ranking => ({
      ...makeRanking(teamId, 'Recreational'),
      wins: 0,
      losses: 0,
      gamesWon: 0,
      gamesLost: 0,
      powerScore: null,
    });
    render(
      <RankingsDesktopView
        rankings={[makeRanking('a', 'Competitive'), unplayed('b'), unplayed('c')]}
        {...defaultProps}
      />
    );

    expect(screen.getByTestId('division-Competitive')).toHaveAttribute('data-count', '1');
    expect(screen.queryByTestId('division-Recreational')).not.toBeInTheDocument();
    const line = screen.getByTestId('divisions-without-games');
    expect(line).toHaveTextContent('No games yet');
    expect(line).toHaveTextContent('Recreational 2 teams');
  });

  it('shows no ruled line when every division has played', () => {
    render(
      <RankingsDesktopView
        rankings={[makeRanking('a', 'Competitive'), makeRanking('b', 'Recreational')]}
        {...defaultProps}
      />
    );

    expect(screen.queryByTestId('divisions-without-games')).not.toBeInTheDocument();
  });

  it('groups teams without a division under "Unassigned"', () => {
    render(<RankingsDesktopView rankings={[makeRanking('a')]} {...defaultProps} />);
    expect(screen.getByTestId('division-Unassigned')).toHaveAttribute('data-count', '1');
  });

  it('renders a single "All Teams" section in unified view', () => {
    render(
      <RankingsDesktopView
        rankings={[makeRanking('a', 'Competitive'), makeRanking('b', 'Recreational')]}
        {...defaultProps}
        showUnified
      />
    );

    expect(screen.getByTestId('division-All Teams')).toHaveAttribute('data-count', '2');
    expect(screen.queryByTestId('division-Competitive')).not.toBeInTheDocument();
    expect(screen.getByTestId('division-All Teams')).toHaveAttribute('data-unified', 'true');
  });

  it('passes the resolved light theme down to sections', () => {
    render(<RankingsDesktopView rankings={[makeRanking('a', 'Competitive')]} {...defaultProps} />);
    expect(screen.getByTestId('division-Competitive')).toHaveAttribute('data-light', 'true');
  });

  it('renders nothing for an empty rankings list', () => {
    const { container } = render(<RankingsDesktopView rankings={[]} {...defaultProps} />);
    expect(container.querySelector('[data-testid^="division-"]')).toBeNull();
  });
});
