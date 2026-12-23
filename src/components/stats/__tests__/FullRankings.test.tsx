import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let mockIsMobile = false;
let mockActiveSeason: {
  data?: { start_date: string } | null;
  isSuccess: boolean;
} = { data: null, isSuccess: true };

vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => mockActiveSeason,
}));

vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => mockIsMobile,
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'light' }),
}));

vi.mock('../RankingsTable', () => ({
  default: ({
    rankings,
    showUnified,
    myTeamId,
    view,
  }: {
    rankings: Array<{ teamId: string; teamName: string; powerScore: number }>;
    showUnified?: boolean;
    myTeamId?: string | null;
    view?: string;
  }) => (
    <div
      data-testid="rankings-table"
      data-view={view}
      data-unified={String(showUnified)}
      data-my-team={myTeamId ?? ''}
    >
      {rankings.map((ranking) => (
        <div
          key={ranking.teamId}
          data-testid="ranking-row"
          data-team={ranking.teamId}
          data-score={ranking.powerScore}
        >
          {ranking.teamName}
        </div>
      ))}
    </div>
  ),
}));

import { Ranking } from '@/types';

import FullRankings from '../FullRankings';

/**
 * The Division / All choice lives in the address now (UX audit X-14), so these
 * cases need a router. `url` reports where the toggle wrote.
 */
const LocationProbe = () => <div data-testid="url">{useLocation().search}</div>;

const renderRankings = (ui: React.ReactElement, initialPath = '/stats') =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <LocationProbe />
      {ui}
    </MemoryRouter>
  );

const currentSearch = () => screen.getByTestId('url').textContent;

const ranking = (
  teamId: string,
  teamName: string,
  powerScore: number,
  divisionName: string
): Ranking => ({
  teamId,
  teamName,
  wins: 1,
  losses: 0,
  winPercentage: 1,
  gamesWon: 2,
  gamesLost: 0,
  gameWinPercentage: 1,
  sos: 0.5,
  powerScore,
  divisionName,
  headToHead: {},
  closeMatchLosses: 0,
});

const rankings = [
  ranking('low', 'Low Seed', 40, 'Classic'),
  ranking('high', 'High Seed', 90, 'Premier'),
  ranking('mid', 'Mid Seed', 70, 'Premier'),
];

describe('FullRankings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsMobile = false;
  });

  it('defaults to division view and passes rankings through without all-teams sorting', () => {
    renderRankings(<FullRankings rankings={rankings} myTeamId="mid" />);

    expect(screen.getByTestId('rankings-table')).toHaveAttribute('data-view', 'division');
    expect(screen.getByTestId('rankings-table')).toHaveAttribute('data-unified', 'false');
    expect(screen.getByTestId('rankings-table')).toHaveAttribute('data-my-team', 'mid');
    expect(screen.getAllByTestId('ranking-row').map((row) => row.dataset.team)).toEqual([
      'low',
      'high',
      'mid',
    ]);
  });

  it('switches to all-teams view and sorts populated rankings by power score', async () => {
    renderRankings(<FullRankings rankings={rankings} />);

    await userEvent.click(screen.getByRole('radio', { name: 'View All Teams' }));

    expect(screen.getByTestId('rankings-table')).toHaveAttribute('data-view', 'all');
    expect(screen.getByTestId('rankings-table')).toHaveAttribute('data-unified', 'true');
    expect(screen.getAllByTestId('ranking-row').map((row) => row.dataset.team)).toEqual([
      'high',
      'mid',
      'low',
    ]);
  });

  // UX audit X-14: the choice reset on every visit and could not be shared.
  it('writes the all-teams view to the address, and drops it on the way back', async () => {
    renderRankings(<FullRankings rankings={rankings} />);

    expect(currentSearch()).toBe('');

    await userEvent.click(screen.getByRole('radio', { name: 'View All Teams' }));
    expect(currentSearch()).toBe('?view=all');

    await userEvent.click(screen.getByRole('radio', { name: 'View by Division' }));
    expect(currentSearch()).toBe('');
  });

  it('opens on the view the address names', () => {
    renderRankings(<FullRankings rankings={rankings} />, '/stats?view=all');

    expect(screen.getByTestId('rankings-table')).toHaveAttribute('data-view', 'all');
  });

  // Off-season: no division has a game, so the toggle would change nothing.
  describe('before any division has a game', () => {
    const fresh = () =>
      rankings.map((r) => ({
        ...r,
        wins: 0,
        losses: 0,
        gamesWon: 0,
        gamesLost: 0,
        powerScore: null,
        // Real names, so the league's division order applies (input lists
        // Recreational first).
        divisionName: r.divisionName === 'Classic' ? 'Recreational' : 'Competitive',
      }));

    beforeEach(() => {
      mockActiveSeason = { data: null, isSuccess: true };
    });

    it('hides the Division/All toggle and the table, and shows one ruled block', () => {
      renderRankings(<FullRankings rankings={fresh()} />);

      expect(screen.queryByRole('radio', { name: 'View All Teams' })).not.toBeInTheDocument();
      expect(screen.queryByText(/^Ranked by/)).not.toBeInTheDocument();
      expect(screen.queryByTestId('rankings-table')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('divisions-without-games')).toHaveLength(1);
    });

    // The strip holds the only button that opens the card again.
    it('opens a collapsed card when a new season empties the standings', async () => {
      const { rerender } = render(<FullRankings rankings={rankings} />, { wrapper: MemoryRouter });
      await userEvent.click(screen.getByRole('button', { name: 'Collapse current standings' }));

      rerender(<FullRankings rankings={fresh()} />);

      expect(screen.getByTestId('divisions-without-games')).toBeInTheDocument();
    });

    it('says off-season with the team count per division, in division order', () => {
      renderRankings(<FullRankings rankings={fresh()} />, '/stats?view=all');

      expect(screen.getByText('Off-season · No games yet')).toBeInTheDocument();
      const items = screen.getAllByRole('listitem').map((li) => li.textContent);
      expect(items).toEqual(['·Competitive 2 teams', '·Recreational 1 teams']);
      expect(screen.getByRole('link', { name: /Last season.s champions/ })).toHaveAttribute(
        'href',
        '/history'
      );
    });

    it('says the season has not started when the active season starts later', () => {
      mockActiveSeason = { data: { start_date: '2999-01-01' }, isSuccess: true };
      renderRankings(<FullRankings rankings={fresh()} />);

      expect(screen.getByText('Season not started')).toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('says only "No games yet" once the active season has started', () => {
      mockActiveSeason = { data: { start_date: '2000-01-01' }, isSuccess: true };
      renderRankings(<FullRankings rankings={fresh()} />);

      expect(screen.getByText('No games yet')).toBeInTheDocument();
    });

    it('says only "No games yet" while the season loads or fails', () => {
      mockActiveSeason = { data: undefined, isSuccess: false };
      renderRankings(<FullRankings rankings={fresh()} />);

      expect(screen.getByText('No games yet')).toBeInTheDocument();
      expect(screen.queryByText(/Off-season/)).not.toBeInTheDocument();
    });
  });

  it('keeps the Division/All toggle once one team has played', () => {
    const mixed = rankings.map((r, i) =>
      i === 0 ? r : { ...r, wins: 0, losses: 0, gamesWon: 0, gamesLost: 0, powerScore: null }
    );
    renderRankings(<FullRankings rankings={mixed} />);

    expect(screen.getByRole('radio', { name: 'View All Teams' })).toBeInTheDocument();
  });

  it('hides the division/all filter controls on mobile while keeping division rankings visible', () => {
    mockIsMobile = true;

    renderRankings(<FullRankings rankings={rankings} />);

    expect(screen.queryByRole('radio', { name: 'View All Teams' })).not.toBeInTheDocument();
    expect(screen.getByTestId('rankings-table')).toHaveAttribute('data-view', 'division');
  });

  // On a desktop the strip says the order; a phone says it over its cards.
  it('names the sort in the strip on a desktop, from the address', () => {
    renderRankings(<FullRankings rankings={rankings} />, '/stats?sort=wins');
    expect(screen.getByText(/^Ranked by/)).toHaveTextContent('Ranked by Wins, highest first');
  });

  it('has no strip and no collapse button on a phone', () => {
    mockIsMobile = true;
    renderRankings(<FullRankings rankings={rankings} />);

    expect(screen.queryByText(/^Ranked by/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /current standings/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Current Standings' })).toHaveClass(
      'sr-only'
    );
  });

  it('collapses and opens again on a desktop', async () => {
    renderRankings(<FullRankings rankings={rankings} />);

    await userEvent.click(screen.getByRole('button', { name: 'Collapse current standings' }));
    expect(screen.queryByTestId('rankings-table')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Expand current standings' }));
    expect(screen.getByTestId('rankings-table')).toBeInTheDocument();
  });
});
