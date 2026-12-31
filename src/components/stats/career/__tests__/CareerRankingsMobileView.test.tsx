import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import CareerRankingsMobileView from '@/components/stats/career/CareerRankingsMobileView';
import type { CareerSortOptions } from '@/components/stats/career/types';
import type { CareerRanking } from '@/types/career';

vi.mock('@/components/shared/TeamLogo', () => ({
  TeamLogo: ({
    teamName,
    decorative,
    loading,
  }: {
    teamName: string;
    decorative?: boolean;
    loading?: string;
  }) => <img alt={teamName} src="" aria-hidden={decorative || undefined} data-loading={loading} />,
}));

// Radix ToggleGroup drives the compact/detailed switch, and jsdom implements
// none of the pointer-capture API it calls.
beforeAll(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

/** The rows in the order given, each with its number. */
const placed = (rankings: CareerRanking[]) =>
  rankings.map((row, index) => ({ ranking: row, place: index + 1 }));

const ranking = (overrides: Partial<CareerRanking>): CareerRanking => ({
  teamId: 'team-1',
  teamName: 'Rail Riders',
  logoUrl: null,
  imageUrl: null,
  divisionName: 'Competitive',
  careerMatchWins: 20,
  careerMatchLosses: 10,
  careerWinPercentage: 0.667,
  careerGameWins: 45,
  careerGameLosses: 25,
  careerGameWinPercentage: 0.643,
  careerPlayoffWins: 3,
  careerPlayoffLosses: 1,
  careerPlayoffWinPercentage: 0.75,
  championships: 0,
  runnerUps: 0,
  careerSweepRate: 0.3,
  careerClutchWinPct: 0.5,
  careerClutchGame3s: 4,
  careerPowerScore: 1520,
  careerSos: 0.512,
  playoffFinishes: 2,
  ...overrides,
});

const rankings = [
  ranking({ teamId: 'team-1', teamName: 'Rail Riders', championships: 2, runnerUps: 1 }),
  ranking({
    teamId: 'team-2',
    teamName: 'Bag Bandits',
    careerMatchWins: 12,
    careerMatchLosses: 18,
    careerWinPercentage: 0.4,
    careerGameWinPercentage: 0.41,
    careerPowerScore: 1180,
  }),
];

const sortOptions: CareerSortOptions = { field: 'careerPowerScore', direction: 'desc' };

const renderView = (props: Partial<React.ComponentProps<typeof CareerRankingsMobileView>> = {}) => {
  const onSortChange = vi.fn();
  const view = render(
    <MemoryRouter>
      <CareerRankingsMobileView
        rows={placed(rankings)}
        sortOptions={sortOptions}
        onSortChange={onSortChange}
        {...props}
      />
    </MemoryRouter>
  );
  return { ...view, onSortChange };
};

const picker = () => screen.getByRole('combobox', { name: 'Ranked by' });
const options = () =>
  within(picker())
    .getAllByRole('option')
    .map((option) => option.textContent);

/** The label and the number on the right of a team's compact card. */
const cardFigure = (teamName: string) => {
  const row = screen.getByRole('link', { name: new RegExp(`^${teamName}`) }).parentElement;
  return [...(row?.lastElementChild?.children ?? [])].map((part) => part.textContent);
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('CareerRankingsMobileView', () => {
  it('starts in compact view and lists every team in order', () => {
    renderView();

    expect(screen.getByText('Rail Riders')).toBeInTheDocument();
    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
    // Compact cards show the rank, the record and a Power figure.
    expect(screen.getByText('20-10')).toBeInTheDocument();
    expect(screen.getByText('(66.7%)')).toBeInTheDocument();
    expect(cardFigure('Bag Bandits')).toEqual(['Power', '1180.0']);
  });

  it('shows a trophy count for a multiple-time champion', () => {
    renderView();
    expect(screen.getByText('×2')).toBeInTheDocument();
  });

  it('restores the detailed view from localStorage', () => {
    localStorage.setItem('careerRankingsDetailedView', 'true');
    renderView();

    // Detailed cards add per-stat tiles that the compact card has no room for.
    expect(screen.getAllByText('SOS')).not.toHaveLength(0);
    expect(screen.getAllByText('Game %')).toHaveLength(2);
    expect(screen.getAllByText('0.512')).toHaveLength(2);
  });

  it('switches to the detailed view and remembers the choice', async () => {
    const user = userEvent.setup();
    renderView();

    await user.click(screen.getByRole('radio', { name: /detailed/i }));

    expect(screen.getAllByText('Game %')).toHaveLength(2);
    expect(localStorage.getItem('careerRankingsDetailedView')).toBe('true');
  });

  it('switches back to compact and remembers that too', async () => {
    const user = userEvent.setup();
    localStorage.setItem('careerRankingsDetailedView', 'true');
    renderView();

    await user.click(screen.getByRole('radio', { name: /compact/i }));

    expect(screen.queryByText('0.512')).not.toBeInTheDocument();
    expect(localStorage.getItem('careerRankingsDetailedView')).toBe('false');
  });

  describe('Ranked by', () => {
    it.each(['false', 'true'])('says what the rows are ranked by (detailed: %s)', (detailed) => {
      localStorage.setItem('careerRankingsDetailedView', detailed);
      renderView();

      expect(picker()).toHaveDisplayValue('Power');
      expect(options()).toEqual(['Power', 'Win %', 'SOS', 'Titles']);
      expect(
        screen.getByRole('button', { name: 'Sorted highest first. Turn the order round.' })
      ).toBeInTheDocument();
    });

    // jsdom does no layout, so this pins the classes: 44px to tap, and 16px
    // text, because iOS zooms the page into a smaller field.
    it('is 44px tall with 16px text', () => {
      renderView();

      expect(picker()).toHaveClass('min-h-11', 'text-base');
      for (const name of ['Compact', 'Detailed']) {
        expect(screen.getByRole('radio', { name })).toHaveClass('min-h-11');
      }
    });

    it('reports the column picked, and the same column again from the arrow', async () => {
      const user = userEvent.setup();
      const { onSortChange } = renderView();

      await user.selectOptions(picker(), 'Win %');
      expect(onSortChange).toHaveBeenLastCalledWith('careerWinPercentage');

      await user.click(screen.getByRole('button', { name: /^Sorted highest first/ }));
      expect(onSortChange).toHaveBeenLastCalledWith('careerPowerScore');
    });

    it('says lowest first in words and with an up arrow', () => {
      renderView({ sortOptions: { field: 'championships', direction: 'asc' } });

      expect(picker()).toHaveDisplayValue('Titles');
      const arrow = screen.getByRole('button', { name: /^Sorted lowest first/ });
      expect(arrow.querySelector('svg.lucide-arrow-up')).not.toBeNull();
    });
  });

  // The number on the right is the one that orders the rows. The last four
  // sorts are not in the phone's picker: a shared `?csort=` can bring them.
  describe('the number on the compact card', () => {
    it.each([
      ['careerPowerScore', 'Power', '1520.0', 4],
      ['careerWinPercentage', 'Win %', '66.7%', 4],
      ['careerSos', 'SOS', '0.512', 4],
      ['championships', 'Titles', '2', 4],
      ['careerMatchWins', 'Wins', '20', 5],
      ['careerGameWins', 'Games', '45-25', 5],
      ['careerGameWinPercentage', 'Game %', '64.3%', 5],
      ['careerPlayoffWins', 'Playoff', '3-1', 5],
    ])('sorted by %s it reads %s %s', (field, label, value, offered) => {
      renderView({ sortOptions: { field, direction: 'desc' } });

      expect(cardFigure('Rail Riders')).toEqual([label, value]);
      expect(picker()).toHaveDisplayValue(label);
      expect(options()).toHaveLength(offered);
    });

    it('shows a dash for a team with no playoff match', () => {
      renderView({
        rows: placed([ranking({ careerPlayoffWins: 0, careerPlayoffLosses: 0 })]),
        sortOptions: { field: 'careerPlayoffWins', direction: 'desc' },
      });

      expect(cardFigure('Rail Riders')).toEqual(['Playoff', '-']);
    });

    it('leaves the title seal out when the number is the titles', () => {
      renderView({ sortOptions: { field: 'championships', direction: 'desc' } });

      expect(screen.queryByText('2 titles')).not.toBeInTheDocument();
    });
  });

  it('prints a navy runner-up seal for a team that never won', () => {
    localStorage.setItem('careerRankingsDetailedView', 'true');
    const { container } = renderView({
      rows: placed([ranking({ teamId: 'team-3', teamName: 'Corn Stars', runnerUps: 3 })]),
    });

    expect(screen.getByText('3 runner-up finishes')).toBeInTheDocument();
    expect(screen.getByText('×3')).toBeInTheDocument();
    expect(container.querySelector('[data-placement="runner_up"]')).not.toBeNull();
    expect(screen.queryByText('🥈×3')).not.toBeInTheDocument();
  });

  it('prints title and runner-up seals with counts on the detailed card', () => {
    localStorage.setItem('careerRankingsDetailedView', 'true');
    renderView({
      rows: placed([
        ranking({ teamId: 'team-4', teamName: 'Sack Lunch', championships: 2, runnerUps: 1 }),
      ]),
    });

    expect(screen.getByText('2 titles')).toBeInTheDocument();
    expect(screen.getByText('1 runner-up finish')).toBeInTheDocument();
    expect(screen.queryByText('🏆')).not.toBeInTheDocument();
  });

  it('prints one title seal with a count on the compact card', () => {
    localStorage.setItem('careerRankingsDetailedView', 'false');
    renderView({
      rows: placed([ranking({ teamId: 'team-5', teamName: 'Bag Daddies', championships: 3 })]),
    });

    expect(screen.getByText('3 titles')).toBeInTheDocument();
    expect(screen.getByText('×3')).toBeInTheDocument();
  });

  it('links each team to its details page', () => {
    renderView();

    const link = screen.getByRole('link', { name: /^Rail Riders/ });
    expect(link).toHaveAttribute('href', '/teams/rail-riders');
    // The spoken name starts with the visible name and says it once (axe
    // label-content-name-mismatch): no "View … team details", logo hidden.
    expect(link).not.toHaveAttribute('aria-label');
    expect(link.querySelector('img')).toHaveAttribute('aria-hidden', 'true');
  });

  it('opens the team page without also triggering a click on the surrounding card', async () => {
    const user = userEvent.setup();
    const onOuterClick = vi.fn();
    render(
      <MemoryRouter>
        <div onClick={onOuterClick}>
          <CareerRankingsMobileView
            rows={placed(rankings)}
            sortOptions={sortOptions}
            onSortChange={vi.fn()}
          />
        </div>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('link', { name: /^Rail Riders/ }));

    expect(onOuterClick).not.toHaveBeenCalled();
  });

  it('renders an empty list without error when there are no rankings', () => {
    renderView({ rows: placed([]) });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('colours the game-win percentage by band', () => {
    localStorage.setItem('careerRankingsDetailedView', 'true');
    const bands: Array<[number, string]> = [
      [0.8, 'text-green-800'],
      [0.65, 'text-blue-700'],
      [0.45, 'text-orange-800'],
      [0.2, 'text-red-700'],
    ];

    for (const [pct, expectedClass] of bands) {
      const { unmount } = renderView({
        rows: placed([ranking({ teamId: 'solo', careerGameWinPercentage: pct })]),
      });

      const tile = screen.getByText('Game %').parentElement as HTMLElement;
      const value = within(tile).getByText(`${(pct * 100).toFixed(1)}%`);
      expect(value.className).toContain(expectedClass);

      unmount();
    }
  });

  // On a tablet the cards stand in for the table (too narrow for it), so they
  // must not lose anything the table had: every column, and a sort for each.
  describe('wide (cards in place of the table)', () => {
    const TABLE_SORTS = ['Power', 'Wins', 'Win %', 'Games', 'Game %', 'Playoff', 'Titles', 'SOS'];

    it.each([
      ['compact', 'false'],
      ['detailed', 'true'],
    ])('offers every table sort in the %s view', (_view, saved) => {
      localStorage.setItem('careerRankingsDetailedView', saved);
      renderView({ wide: true });

      expect(options()).toEqual(TABLE_SORTS);
    });

    it('sorts by a column the phone cards do not offer', async () => {
      const { onSortChange } = renderView({ wide: true });

      await userEvent.selectOptions(picker(), 'Playoff');

      expect(onSortChange).toHaveBeenCalledWith('careerPlayoffWins');
    });

    it('shows the playoff record in the detailed card, as the table does', () => {
      localStorage.setItem('careerRankingsDetailedView', 'true');
      renderView({ wide: true });

      expect(screen.getAllByText('3-1')).toHaveLength(2);
      expect(screen.getAllByText('3-1')[0].previousElementSibling).toHaveTextContent('Playoff');
    });

    it('adds the playoff record to the phone card when it orders the rows', () => {
      localStorage.setItem('careerRankingsDetailedView', 'true');
      renderView({ sortOptions: { field: 'careerPlayoffWins', direction: 'desc' } });

      expect(screen.getAllByText('3-1')).toHaveLength(2);
    });

    it('leaves the phone cards as they were', () => {
      localStorage.setItem('careerRankingsDetailedView', 'true');
      renderView();

      expect(screen.queryByText('3-1')).not.toBeInTheDocument();
      expect(options()).not.toContain('Wins');
    });

    it('loads the first eight logos at once and the rest near the screen', () => {
      const many = Array.from({ length: 10 }, (_, i) =>
        ranking({ teamId: `t${i}`, teamName: `Team ${i}` })
      );
      const { container } = renderView({ rows: placed(many) });

      const loading = [...container.querySelectorAll('img')].map((img) => img.dataset.loading);
      expect(loading).toEqual([...Array(8).fill('eager'), 'lazy', 'lazy']);
    });
  });

  describe('while a corrected result leaves a figure open', () => {
    const held = ranking({
      inReview: {
        careerPowerScore: { low: 60, high: 70 },
        careerMatchWins: { low: 19, high: 20 },
      },
    });

    it.each([['false'], ['true']])('shows no number for it and no rank (detailed: %s)', (view) => {
      localStorage.setItem('careerRankingsDetailedView', view);
      const { container } = renderView({ rows: [{ ranking: held, place: null }] });

      expect(container).toHaveTextContent('Record under review');
      expect(container).toHaveTextContent('–');
      expect(container).not.toHaveTextContent('1520');
      expect(container).not.toHaveTextContent('20-10');
    });

    it.each([['false'], ['true']])('says how many titles it can be (detailed: %s)', (view) => {
      localStorage.setItem('careerRankingsDetailedView', view);
      const open = ranking({
        championships: 2,
        runnerUps: 1,
        inReview: { championships: { low: 2, high: 3 } },
      });
      const { container } = renderView({ rows: [{ ranking: open, place: null }] });

      expect(container).toHaveTextContent('2 or 3 titles');
      expect(container.querySelector('[data-placement="champion"]')).toBeNull();
      // The second place is sure. Only the detailed card shows it.
      expect(container.querySelectorAll('[data-placement="runner_up"]')).toHaveLength(
        view === 'true' ? 1 : 0
      );
    });

    it.each([['false'], ['true']])('says so with no sure title (detailed: %s)', (view) => {
      localStorage.setItem('careerRankingsDetailedView', view);
      const open = ranking({
        championships: 0,
        runnerUps: 0,
        inReview: { championships: { low: 0, high: 1 } },
      });
      const { container } = renderView({ rows: [{ ranking: open, place: null }] });

      expect(container).toHaveTextContent('Titles under review');
    });
  });
});
