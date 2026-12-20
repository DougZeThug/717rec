import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

let mockIsMobile = false;

vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => mockIsMobile,
}));

vi.mock('@/components/stats/RankingsDesktopView', () => ({
  default: ({
    sortOptions,
    onSortChange,
    rankings,
    expandedTeam,
    toggleExpand,
  }: {
    sortOptions: { field: string; direction: string };
    onSortChange: (field: string) => void;
    rankings: { teamId: string; divisionRank?: number }[];
    expandedTeam: string | null;
    toggleExpand: (id: string) => void;
  }) => (
    <div
      data-testid="desktop-view"
      data-sort-field={sortOptions.field}
      data-sort-direction={sortOptions.direction}
      data-expanded-team={expandedTeam ?? ''}
    >
      <button data-testid="sort-powerScore" onClick={() => onSortChange('powerScore')}>
        Sort powerScore
      </button>
      <button data-testid="sort-wins" onClick={() => onSortChange('wins')}>
        Sort wins
      </button>
      {rankings.map((r) => (
        <div key={r.teamId} data-testid={`team-row-${r.teamId}`}>
          <span data-testid={`div-rank-${r.teamId}`}>{r.divisionRank ?? ''}</span>
          <button data-testid={`expand-${r.teamId}`} onClick={() => toggleExpand(r.teamId)}>
            Expand
          </button>
        </div>
      ))}
    </div>
  ),
}));

vi.mock('@/components/stats/RankingsMobileView', () => ({
  default: ({
    sortOptions,
    onSortChange,
    rankings,
  }: {
    sortOptions: { field: string; direction: string };
    onSortChange: (field: string) => void;
    rankings: { teamId: string }[];
  }) => (
    <div
      data-testid="mobile-view"
      data-sort-field={sortOptions.field}
      data-sort-direction={sortOptions.direction}
    >
      <button data-testid="mobile-sort-wins" onClick={() => onSortChange('wins')}>
        Sort wins
      </button>
      {rankings.map((r) => (
        <div key={r.teamId} data-testid={`mobile-team-${r.teamId}`} />
      ))}
    </div>
  ),
}));

// ─── Import after mocks ───────────────────────────────────────────────────────

import { Ranking } from '@/types';

import RankingsTable from '../RankingsTable';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const makeRanking = (overrides: Partial<Ranking> = {}): Ranking => ({
  teamId: 'team-1',
  teamName: 'Team One',
  wins: 5,
  losses: 2,
  winPercentage: 0.714,
  gamesWon: 12,
  gamesLost: 6,
  gameWinPercentage: 0.667,
  sos: 0.6,
  powerScore: 75,
  headToHead: {},
  closeMatchLosses: 0,
  ...overrides,
});

const divisionRankings: Ranking[] = [
  makeRanking({ teamId: 'alpha', teamName: 'Alpha', powerScore: 90, divisionName: 'Div A' }),
  makeRanking({ teamId: 'beta', teamName: 'Beta', powerScore: 70, divisionName: 'Div A' }),
  makeRanking({ teamId: 'gamma', teamName: 'Gamma', powerScore: 80, divisionName: 'Div B' }),
];

/** Shows the address, so a test can read what the sort wrote there. */
const Address = () => {
  const location = useLocation();
  return <div data-testid="address">{location.pathname + location.search}</div>;
};

// The sort lives in the address, so the table needs a router around it.
const renderAt = (ui: React.ReactElement, path = '/stats') =>
  render(ui, {
    wrapper: ({ children }) => (
      <MemoryRouter initialEntries={[path]}>
        {children}
        <Address />
      </MemoryRouter>
    ),
  });

const address = () => screen.getByTestId('address').textContent;

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('RankingsTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsMobile = false;
    localStorage.clear();
  });

  describe('responsive rendering', () => {
    it('renders RankingsDesktopView when not mobile', () => {
      renderAt(<RankingsTable rankings={[]} />);
      expect(screen.getByTestId('desktop-view')).toBeInTheDocument();
      expect(screen.queryByTestId('mobile-view')).not.toBeInTheDocument();
    });

    it('renders RankingsMobileView when mobile', () => {
      mockIsMobile = true;
      renderAt(<RankingsTable rankings={[]} />);
      expect(screen.getByTestId('mobile-view')).toBeInTheDocument();
      expect(screen.queryByTestId('desktop-view')).not.toBeInTheDocument();
    });
  });

  describe('default sort state', () => {
    it('defaults to powerScore descending', () => {
      renderAt(<RankingsTable rankings={[]} />);
      const view = screen.getByTestId('desktop-view');
      expect(view.dataset.sortField).toBe('powerScore');
      expect(view.dataset.sortDirection).toBe('desc');
    });
  });

  describe('sort behaviour', () => {
    it('clicking the same field toggles direction from desc to asc', async () => {
      renderAt(<RankingsTable rankings={[]} />);

      await userEvent.click(screen.getByTestId('sort-powerScore'));

      const view = screen.getByTestId('desktop-view');
      expect(view.dataset.sortField).toBe('powerScore');
      expect(view.dataset.sortDirection).toBe('asc');
    });

    it('clicking the same field twice returns to desc', async () => {
      renderAt(<RankingsTable rankings={[]} />);

      await userEvent.click(screen.getByTestId('sort-powerScore'));
      await userEvent.click(screen.getByTestId('sort-powerScore'));

      expect(screen.getByTestId('desktop-view').dataset.sortDirection).toBe('desc');
    });

    it('clicking a different field resets direction to desc', async () => {
      renderAt(<RankingsTable rankings={[]} />);

      // First toggle powerScore to asc
      await userEvent.click(screen.getByTestId('sort-powerScore'));
      // Then switch to a different field
      await userEvent.click(screen.getByTestId('sort-wins'));

      const view = screen.getByTestId('desktop-view');
      expect(view.dataset.sortField).toBe('wins');
      expect(view.dataset.sortDirection).toBe('desc');
    });

    // The chosen sort used to be written to localStorage and never read back,
    // so the write did nothing at all. It is gone; the sort now lives in the
    // address instead. See B-34 in docs/product-description/bug-triage.md.
    it('does not write the chosen sort to browser storage', async () => {
      renderAt(<RankingsTable rankings={[]} />);

      await userEvent.click(screen.getByTestId('sort-wins'));

      expect(localStorage.getItem('rankingsSortOptions')).toBeNull();
    });
  });

  // Back from a team page used to put the table back in power-score order.
  describe('the sort in the address', () => {
    it('writes the chosen column, then the direction, and keeps the view', async () => {
      renderAt(<RankingsTable rankings={[]} />, '/stats?view=all');

      await userEvent.click(screen.getByTestId('sort-wins'));
      expect(address()).toBe('/stats?view=all&sort=wins');

      await userEvent.click(screen.getByTestId('sort-wins'));
      expect(address()).toBe('/stats?view=all&sort=wins-asc');
    });

    it('leaves a plain address for the default sort', async () => {
      renderAt(<RankingsTable rankings={[]} />, '/stats?sort=powerScore-asc');

      await userEvent.click(screen.getByTestId('sort-powerScore'));

      expect(address()).toBe('/stats');
      expect(screen.getByTestId('desktop-view').dataset.sortDirection).toBe('desc');
    });

    it('opens on the sort the address names', () => {
      renderAt(<RankingsTable rankings={divisionRankings} />, '/stats?sort=powerScore-asc');

      const view = screen.getByTestId('desktop-view');
      expect(view.dataset.sortField).toBe('powerScore');
      expect(view.dataset.sortDirection).toBe('asc');
      // Shown order follows the sort: lowest power score first.
      const rows = screen.getAllByTestId(/^team-row-/).map((row) => row.dataset.testid);
      expect(rows).toEqual(['team-row-beta', 'team-row-gamma', 'team-row-alpha']);
    });

    it('falls back to power score for a column it does not know', () => {
      renderAt(<RankingsTable rankings={[]} />, '/stats?sort=shoeSize');

      const view = screen.getByTestId('desktop-view');
      expect(view.dataset.sortField).toBe('powerScore');
      expect(view.dataset.sortDirection).toBe('desc');
    });

    it('is the same sort on a phone', () => {
      mockIsMobile = true;
      renderAt(<RankingsTable rankings={[]} />, '/stats?sort=wins');

      expect(screen.getByTestId('mobile-view').dataset.sortField).toBe('wins');
    });
  });

  describe('division rank calculation', () => {
    it('assigns rank 1 to the highest-power-score team within a division', () => {
      renderAt(<RankingsTable rankings={divisionRankings} />);

      // alpha (score 90) should be rank 1 in Div A
      expect(screen.getByTestId('div-rank-alpha').textContent).toBe('1');
      // beta (score 70) should be rank 2 in Div A
      expect(screen.getByTestId('div-rank-beta').textContent).toBe('2');
    });

    it('assigns independent ranks to teams in different divisions', () => {
      renderAt(<RankingsTable rankings={divisionRankings} />);

      // gamma is the only team in Div B — should be rank 1
      expect(screen.getByTestId('div-rank-gamma').textContent).toBe('1');
    });

    it('does not give a division rank to teams without a divisionName', () => {
      const rankings = [
        makeRanking({ teamId: 'nodiv', teamName: 'No Division', divisionName: null }),
      ];
      renderAt(<RankingsTable rankings={rankings} />);

      expect(screen.getByTestId('div-rank-nodiv').textContent).toBe('');
    });
  });

  describe('expand toggle', () => {
    it('sets expandedTeam when a team row is expanded', async () => {
      renderAt(<RankingsTable rankings={[makeRanking({ teamId: 'team-x' })]} />);

      await userEvent.click(screen.getByTestId('expand-team-x'));

      expect(screen.getByTestId('desktop-view').dataset.expandedTeam).toBe('team-x');
    });

    it('collapses by clicking the same expanded team again', async () => {
      renderAt(<RankingsTable rankings={[makeRanking({ teamId: 'team-x' })]} />);

      await userEvent.click(screen.getByTestId('expand-team-x'));
      await userEvent.click(screen.getByTestId('expand-team-x'));

      expect(screen.getByTestId('desktop-view').dataset.expandedTeam).toBe('');
    });
  });
});
