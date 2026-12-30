import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

let mockIsMobile = false;

vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => mockIsMobile,
}));

vi.mock('@/components/stats/career/CareerRankingsDesktopView', () => ({
  default: ({
    sortOptions,
    onSortChange,
    rows,
  }: {
    sortOptions: { field: string; direction: string };
    onSortChange: (field: string) => void;
    rows: { ranking: { teamId: string; careerPowerScore: number } }[];
  }) => (
    <div
      data-testid="career-desktop-view"
      data-sort-field={sortOptions.field}
      data-sort-direction={sortOptions.direction}
    >
      <button data-testid="sort-careerPowerScore" onClick={() => onSortChange('careerPowerScore')}>
        Sort careerPowerScore
      </button>
      <button data-testid="sort-careerMatchWins" onClick={() => onSortChange('careerMatchWins')}>
        Sort careerMatchWins
      </button>
      {rows.map(({ ranking: r }) => (
        <div
          key={r.teamId}
          data-testid={`career-row-${r.teamId}`}
          data-power-score={r.careerPowerScore}
        />
      ))}
    </div>
  ),
}));

vi.mock('@/components/stats/career/CareerRankingsMobileView', () => ({
  default: ({
    sortOptions,
    onSortChange,
    wide,
  }: {
    sortOptions: { field: string; direction: string };
    onSortChange: (field: string) => void;
    wide?: boolean;
  }) => (
    <div
      data-wide={String(Boolean(wide))}
      data-testid="career-mobile-view"
      data-sort-field={sortOptions.field}
      data-sort-direction={sortOptions.direction}
    >
      <button
        data-testid="mobile-sort-careerPowerScore"
        onClick={() => onSortChange('careerPowerScore')}
      >
        Sort
      </button>
    </div>
  ),
}));

// ─── Import after mocks ───────────────────────────────────────────────────────

import { CareerRanking } from '@/types/career';

import CareerRankingsTable from '../CareerRankingsTable';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const makeCareerRanking = (overrides: Partial<CareerRanking> = {}): CareerRanking => ({
  teamId: 'team-1',
  teamName: 'Team One',
  careerMatchWins: 10,
  careerMatchLosses: 5,
  careerWinPercentage: 0.667,
  careerGameWins: 25,
  careerGameLosses: 12,
  careerGameWinPercentage: 0.676,
  careerPlayoffWins: 3,
  careerPlayoffLosses: 1,
  careerPlayoffWinPercentage: 0.75,
  championships: 1,
  runnerUps: 0,
  careerSweepRate: 0.3,
  careerClutchWinPct: 0.6,
  careerClutchGame3s: 5,
  careerPowerScore: 80,
  careerSos: 0.55,
  playoffFinishes: 2,
  ...overrides,
});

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

describe('CareerRankingsTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsMobile = false;
  });

  describe('responsive rendering', () => {
    it('renders CareerRankingsDesktopView when not mobile', () => {
      renderAt(<CareerRankingsTable rankings={[]} />);
      expect(screen.getByTestId('career-desktop-view')).toBeInTheDocument();
      expect(screen.queryByTestId('career-mobile-view')).not.toBeInTheDocument();
    });

    it('renders CareerRankingsMobileView when mobile', () => {
      mockIsMobile = true;
      renderAt(<CareerRankingsTable rankings={[]} />);
      expect(screen.getByTestId('career-mobile-view')).toBeInTheDocument();
      expect(screen.queryByTestId('career-desktop-view')).not.toBeInTheDocument();
    });
  });

  // Regression (tablet, 2026-12-18): at a 768px window the card has about
  // 672px, the table needs 858px, and the Team and Power columns overlapped
  // and names vanished. The choice now follows the card's own width.
  describe('room for the table', () => {
    const setRoom = (width: number) =>
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it.each([672, 724, 816, 857])(
      'shows the cards, with every column, when the card is %ipx wide',
      (width) => {
        setRoom(width);
        renderAt(<CareerRankingsTable rankings={[]} />);

        expect(screen.getByTestId('career-mobile-view')).toHaveAttribute('data-wide', 'true');
        expect(screen.queryByTestId('career-desktop-view')).not.toBeInTheDocument();
      }
    );

    it.each([858, 920, 1216])('shows the table when the card is %ipx wide', (width) => {
      setRoom(width);
      renderAt(<CareerRankingsTable rankings={[]} />);

      expect(screen.getByTestId('career-desktop-view')).toBeInTheDocument();
    });

    it('keeps the plain phone cards on a phone, whatever the width', () => {
      mockIsMobile = true;
      setRoom(1216);
      renderAt(<CareerRankingsTable rankings={[]} />);

      expect(screen.getByTestId('career-mobile-view')).toHaveAttribute('data-wide', 'false');
    });

    it('keeps the sort when the window narrows from the table to the cards', async () => {
      const room = setRoom(1216);
      renderAt(<CareerRankingsTable rankings={[]} />);
      await userEvent.click(screen.getByTestId('sort-careerMatchWins'));

      room.mockReturnValue(672);
      act(() => {
        window.dispatchEvent(new Event('resize'));
      });

      const cards = screen.getByTestId('career-mobile-view');
      expect(cards.dataset.sortField).toBe('careerMatchWins');
      expect(cards.dataset.sortDirection).toBe('desc');
    });
  });

  describe('default sort state', () => {
    it('defaults to careerPowerScore descending', () => {
      renderAt(<CareerRankingsTable rankings={[]} />);
      const view = screen.getByTestId('career-desktop-view');
      expect(view.dataset.sortField).toBe('careerPowerScore');
      expect(view.dataset.sortDirection).toBe('desc');
    });
  });

  describe('sort behaviour', () => {
    it('clicking the same field toggles from desc to asc', async () => {
      renderAt(<CareerRankingsTable rankings={[]} />);

      await userEvent.click(screen.getByTestId('sort-careerPowerScore'));

      const view = screen.getByTestId('career-desktop-view');
      expect(view.dataset.sortField).toBe('careerPowerScore');
      expect(view.dataset.sortDirection).toBe('asc');
    });

    it('clicking the same field twice returns to desc', async () => {
      renderAt(<CareerRankingsTable rankings={[]} />);

      await userEvent.click(screen.getByTestId('sort-careerPowerScore'));
      await userEvent.click(screen.getByTestId('sort-careerPowerScore'));

      expect(screen.getByTestId('career-desktop-view').dataset.sortDirection).toBe('desc');
    });

    it('clicking a different field resets direction to desc', async () => {
      renderAt(<CareerRankingsTable rankings={[]} />);

      // Toggle careerPowerScore to asc
      await userEvent.click(screen.getByTestId('sort-careerPowerScore'));
      // Switch to a different field
      await userEvent.click(screen.getByTestId('sort-careerMatchWins'));

      const view = screen.getByTestId('career-desktop-view');
      expect(view.dataset.sortField).toBe('careerMatchWins');
      expect(view.dataset.sortDirection).toBe('desc');
    });
  });

  describe('the sort in the address', () => {
    it('writes its own parameter, apart from the season sort', async () => {
      renderAt(<CareerRankingsTable rankings={[]} />, '/stats?sort=wins');

      await userEvent.click(screen.getByTestId('sort-careerMatchWins'));
      expect(address()).toBe('/stats?sort=wins&csort=careerMatchWins');

      await userEvent.click(screen.getByTestId('sort-careerMatchWins'));
      expect(address()).toBe('/stats?sort=wins&csort=careerMatchWins-asc');
    });

    it('opens on the sort the address names', () => {
      const rankings = [
        makeCareerRanking({ teamId: 'high', careerPowerScore: 90 }),
        makeCareerRanking({ teamId: 'low', careerPowerScore: 40 }),
      ];
      renderAt(<CareerRankingsTable rankings={rankings} />, '/stats?csort=careerPowerScore-asc');

      const rows = screen.getAllByTestId(/^career-row-/);
      expect(rows[0].dataset.powerScore).toBe('40');
    });

    it('falls back to career power score for a column it does not know', () => {
      renderAt(<CareerRankingsTable rankings={[]} />, '/stats?csort=wins');

      expect(screen.getByTestId('career-desktop-view').dataset.sortField).toBe('careerPowerScore');
    });
  });

  describe('sorted rankings passed to view', () => {
    it('passes rankings sorted desc by careerPowerScore by default', () => {
      const rankings = [
        makeCareerRanking({ teamId: 'low', careerPowerScore: 40 }),
        makeCareerRanking({ teamId: 'high', careerPowerScore: 90 }),
        makeCareerRanking({ teamId: 'mid', careerPowerScore: 65 }),
      ];

      renderAt(<CareerRankingsTable rankings={rankings} />);

      const rows = screen.getAllByTestId(/^career-row-/);
      // High score (90) should be first
      expect(rows[0].dataset.powerScore).toBe('90');
      expect(rows[1].dataset.powerScore).toBe('65');
      expect(rows[2].dataset.powerScore).toBe('40');
    });

    it('reverses sort order when field toggled to asc', async () => {
      const rankings = [
        makeCareerRanking({ teamId: 'low', careerPowerScore: 40 }),
        makeCareerRanking({ teamId: 'high', careerPowerScore: 90 }),
      ];

      renderAt(<CareerRankingsTable rankings={rankings} />);

      await userEvent.click(screen.getByTestId('sort-careerPowerScore'));

      const rows = screen.getAllByTestId(/^career-row-/);
      // Ascending: low (40) first
      expect(rows[0].dataset.powerScore).toBe('40');
      expect(rows[1].dataset.powerScore).toBe('90');
    });
  });
});
