import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import CareerRankingsDesktopView from '@/components/stats/career/CareerRankingsDesktopView';
import { CAREER_TABLE_MIN_WIDTH, type CareerSortOptions } from '@/components/stats/career/types';
import type { CareerRanking } from '@/types/career';

vi.mock('@/components/shared/TeamLogo', () => ({
  TeamLogo: ({ teamName }: { teamName: string }) => <img alt={teamName} src="" />,
}));

/** The rows in the order given, each with its number. */
const placed = (rankings: CareerRanking[]) =>
  rankings.map((row, index) => ({ ranking: row, place: index + 1 }));

const ranking = (teamId: string, teamName: string): CareerRanking => ({
  teamId,
  teamName,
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
});

const sortOptions: CareerSortOptions = { field: 'careerPowerScore', direction: 'desc' };

describe('CareerRankingsDesktopView', () => {
  // CareerRankingsTable shows this table only when the card is at least
  // CAREER_TABLE_MIN_WIDTH wide. If a column grows and the number does not,
  // the tablet overlap (Team over Power, names gone) comes back.
  it('needs exactly CAREER_TABLE_MIN_WIDTH: the fixed columns plus the Team minimum', () => {
    render(
      <MemoryRouter>
        <CareerRankingsDesktopView
          rows={placed([ranking('t1', 'Rail Riders')])}
          sortOptions={sortOptions}
          onSortChange={vi.fn()}
        />
      </MemoryRouter>
    );

    const px: Record<string, number> = { 'w-10': 40 };
    const widths = screen.getAllByRole('columnheader').map((th) => {
      const cls = th.className;
      const fixed = /(?:^|\s)w-\[(\d+)px\]/.exec(cls)?.[1];
      const min = /min-w-\[(\d+)px\]/.exec(cls)?.[1];
      const named = Object.keys(px).find((k) => cls.split(/\s+/).includes(k));
      return Number(fixed ?? min ?? (named ? px[named] : NaN));
    });

    expect(widths.every(Number.isFinite)).toBe(true);
    expect(widths.reduce((a, b) => a + b, 0)).toBe(CAREER_TABLE_MIN_WIDTH);
  });

  // jsdom does no layout, so this pins the classes. At the table's narrowest
  // (858px, Team column 150px) a long name wraps to two lines, not "Baggin' & B…".
  it('lets a long team name wrap to two lines instead of cutting it', () => {
    render(
      <MemoryRouter>
        <CareerRankingsDesktopView
          rows={placed([ranking('t1', 'Burning Holes & Taking Souls')])}
          sortOptions={sortOptions}
          onSortChange={vi.fn()}
        />
      </MemoryRouter>
    );

    const name = screen.getByText('Burning Holes & Taking Souls', { selector: 'span' });
    expect(name).toHaveClass('line-clamp-2', '[overflow-wrap:anywhere]', 'min-w-0');
    expect(name).not.toHaveClass('truncate');
  });

  it('colours the rank: gold for 1st, primary for 2nd-3rd, muted after that', () => {
    render(
      <MemoryRouter>
        <CareerRankingsDesktopView
          rows={placed([
            ranking('t1', 'Rail Riders'),
            ranking('t2', 'Bag Bandits'),
            ranking('t3', 'Hole Hunters'),
            ranking('t4', 'Corn Kings'),
          ])}
          sortOptions={sortOptions}
          onSortChange={vi.fn()}
        />
      </MemoryRouter>
    );

    const rankCell = (rank: string) => screen.getByText(rank, { selector: 'td > span' });
    expect(rankCell('1')).toHaveClass('text-amber-700');
    expect(rankCell('2')).toHaveClass('text-primary-text');
    expect(rankCell('3')).toHaveClass('text-primary-text');
    expect(rankCell('4')).toHaveClass('text-muted-foreground');
  });

  describe('the titles column', () => {
    const renderWithTitles = () =>
      render(
        <MemoryRouter>
          <CareerRankingsDesktopView
            rows={placed([{ ...ranking('t1', 'Rail Riders'), championships: 2, runnerUps: 1 }])}
            sortOptions={sortOptions}
            onSortChange={vi.fn()}
          />
        </MemoryRouter>
      );

    it('prints title and runner-up seals', () => {
      const { container } = renderWithTitles();

      expect(screen.getByText('2 titles')).toBeInTheDocument();
      expect(screen.getByText('×2')).toBeInTheDocument();
      expect(screen.getByText('1 runner-up finish')).toBeInTheDocument();
      expect(container.querySelector('[data-placement="champion"]')).not.toBeNull();
      expect(container.querySelector('[data-placement="runner_up"]')).not.toBeNull();
      expect(screen.queryByText(/🏆/u)).not.toBeInTheDocument();
    });
  });

  it('says under review in the place of an open figure, and gives no rank', () => {
    const held = {
      ...ranking('t1', 'Rail Riders'),
      inReview: { careerPowerScore: { low: 60, high: 70 } },
    };
    render(
      <MemoryRouter>
        <CareerRankingsDesktopView
          rows={[{ ranking: held, place: null }]}
          sortOptions={sortOptions}
          onSortChange={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Under review')).toBeInTheDocument();
    expect(screen.queryByText('1520.0')).not.toBeInTheDocument();
    expect(screen.getByText('20-10')).toBeInTheDocument();
    expect(screen.getByText('–')).toHaveClass('paper-rank');
  });

  it.each([
    [0, 'Under review'],
    [7, '7 or 8 titles'],
  ])('says what %i sure titles can be while one is open', (championships, text) => {
    const open = {
      ...ranking('t1', 'Rail Riders'),
      championships,
      runnerUps: 2,
      inReview: { championships: { low: championships, high: championships + 1 } },
    };
    render(
      <MemoryRouter>
        <CareerRankingsDesktopView
          rows={placed([open])}
          sortOptions={sortOptions}
          onSortChange={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(text)).toBeInTheDocument();
    // The second places are sure.
    expect(screen.getByText('2 runner-up finishes')).toBeInTheDocument();
  });
});
