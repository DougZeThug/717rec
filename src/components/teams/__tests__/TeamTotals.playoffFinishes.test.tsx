import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlayoffFinish } from '@/utils/career/types';

import { FinishReview } from '../seasonCard/finishReview';
import TeamTotals from '../TeamTotals';

const { finishes, totalsExtra, brackets } = vi.hoisted(() => ({
  finishes: { current: [] as PlayoffFinish[] },
  totalsExtra: { championships: 0, runner_ups: 0 },
  brackets: {
    current: undefined as
      Array<{ bracketId: string; seasonId: string; drawable: boolean }> | undefined,
  },
}));

vi.mock('@/hooks/career/useTeamTotalsComputed', () => ({
  useTeamTotalsComputed: () => ({
    isLoading: false,
    totals: {
      career_match_wins: 0,
      career_match_losses: 0,
      career_game_wins: 0,
      career_game_losses: 0,
      career_playoff_wins: 0,
      career_playoff_losses: 0,
      championships: totalsExtra.championships,
      runner_ups: totalsExtra.runner_ups,
      career_power_score: 0,
      career_sweep_rate: 0,
      career_sweeps: 0,
      career_clutch_game3s: 0,
      career_clutch_wins: 0,
      career_clutch_win_pct: 0,
      career_sos: 0,
      division_records: {
        competitive: { wins: 0, losses: 0 },
        intermediate: { wins: 0, losses: 0 },
        recreational: { wins: 0, losses: 0 },
      },
      playoff_finishes: finishes.current,
    },
  }),
}));

vi.mock('@/hooks/useLeaguePercentiles', () => ({
  useLeaguePercentiles: () => ({ getTeamPercentiles: () => null }),
}));

vi.mock('@/hooks/history/useTeamPlayoffBrackets', () => ({
  useTeamPlayoffBrackets: () => ({ data: brackets.current }),
}));

const finish = (
  rank: number,
  season_name: string,
  season_start_date: string,
  extra: Partial<PlayoffFinish> = {}
): PlayoffFinish => ({
  rank,
  season_name,
  division_name: 'Competitive',
  season_start_date,
  season_id: `season-${season_name}`,
  champion: rank === 1,
  runner_up: rank === 2,
  ...extra,
});

const renderTotals = () =>
  render(
    <MemoryRouter>
      <TeamTotals teamId="team-1" standalone />
    </MemoryRouter>
  );

// Each row's cells in order: season, finish, division (then the bracket link).
const rows = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((li) => Array.from(li.children, (cell) => cell.textContent).join(' | '));

describe('TeamTotals Playoff History', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    finishes.current = [];
    totalsExtra.championships = 0;
    totalsExtra.runner_ups = 0;
    brackets.current = undefined;
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('withholds a stale runner-up only on the linked season and leaves the cached record intact', () => {
    totalsExtra.runner_ups = 2;
    finishes.current = [
      finish(2, 'Fall 2026', '2026-09-08'),
      finish(2, 'Spring 2026', '2026-04-23'),
    ];
    const { unmount } = render(
      <MemoryRouter>
        <FinishReview.Provider
          value={{ teamId: 'team-1', seasonId: 'season-Fall 2026', runnerUp: false }}
        >
          <TeamTotals teamId="team-1" standalone />
        </FinishReview.Provider>
      </MemoryRouter>
    );
    expect(rows()).toEqual([
      'Fall 2026 | Place under review | Competitive',
      'Spring 2026 | Runner-up | Competitive',
    ]);
    expect(screen.getByText('Runner-ups').parentElement).toHaveTextContent('Runner-ups1');
    unmount();
    renderTotals();
    expect(rows()[0]).toBe('Fall 2026 | Runner-up | Competitive');
    expect(screen.getByText('Runner-ups').parentElement).toHaveTextContent('Runner-ups2');
  });

  it('prints the section label as paper caps', () => {
    renderTotals();
    expect(screen.getByText('Playoff History')).toHaveClass('paper-caps');
  });

  // A team with no honors gets a plain, deliberate line, not a missing section.
  it('says "No playoff finishes yet." for a team with none', () => {
    renderTotals();
    expect(screen.getByText('No playoff finishes yet.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows the playoff record, and "Place under review" when no place is stored', () => {
    finishes.current = [
      finish(3, 'Summer 2 2026', '2026-07-13', { wins: 4, losses: 2 }),
      finish(3, 'Fall 2026', '2026-09-08', { rank: null, wins: 3, losses: 2 }),
    ];
    renderTotals();
    expect(rows()).toEqual([
      'Fall 2026 | Place under review | Competitive · 3-2',
      'Summer 2 2026 | 3rd place | Competitive · 4-2',
    ]);
  });

  it('lists every finish newest season first, not best rank first, with no cap', () => {
    // Rank order, the way computeAllTeamsTotals returns it (the Power Score reads this order).
    finishes.current = [
      finish(1, 'Fall 2019', '2019-09-03'),
      finish(1, 'Summer 1 2026', '2026-05-04'),
      finish(1, 'Spring 2023', '2023-03-06', { division_name: 'Intermediate' }),
      finish(2, 'Fall 2024', '2024-09-03'),
      finish(2, 'Spring 2025', '2025-03-10'),
      finish(2, 'Spring 2020', '2020-03-02', { division_name: 'Intermediate' }),
      finish(3, 'Summer 2 2026', '2026-07-13'),
      finish(3, 'Fall 2021', '2021-09-07', { division_name: 'Intermediate' }),
      finish(4, 'Fall 2025', '2025-09-08'),
      finish(4, 'Spring 2022', '2022-03-07', { division_name: 'Intermediate' }),
    ];
    renderTotals();

    expect(rows()).toEqual([
      'Summer 2 2026 | 3rd place | Competitive',
      'Summer 1 2026 | Champion | Competitive',
      'Fall 2025 | 4th place | Competitive',
      'Spring 2025 | Runner-up | Competitive',
      'Fall 2024 | Runner-up | Competitive',
      'Spring 2023 | Champion | Intermediate',
      'Spring 2022 | 4th place | Intermediate',
      'Fall 2021 | 3rd place | Intermediate',
      'Spring 2020 | Runner-up | Intermediate',
      'Fall 2019 | Champion | Competitive',
    ]);
  });

  // Reconcile: the Championships tile counts the stored title flag, so the
  // list must say "Champion" exactly that often, even where the stored place
  // disagrees (live: one title flag sits on a 3rd place).
  it('says Champion exactly as often as the Championships count', () => {
    totalsExtra.championships = 2;
    finishes.current = [
      finish(3, 'Summer 2 2025', '2025-08-07', { champion: true, runner_up: false }),
      finish(1, 'Fall 2025', '2025-10-02'),
      finish(1, 'Spring 2025', '2025-04-24', { champion: false, runner_up: true }),
    ];
    renderTotals();

    const labels = rows();
    expect(labels.filter((text) => text.split(' | ')[1] === 'Champion')).toHaveLength(
      totalsExtra.championships
    );
    expect(labels).toEqual([
      'Fall 2025 | Champion | Competitive',
      'Summer 2 2025 | Champion | Competitive',
      'Spring 2025 | Runner-up | Competitive',
    ]);
  });

  it('links a finish to its bracket only when it can be drawn', () => {
    finishes.current = [
      finish(1, 'Fall 2026', '2026-10-01', { season_id: 's-fall' }),
      finish(2, 'Spring 2025', '2025-04-24', { season_id: 's-legacy' }),
      finish(3, 'Winter 2026', '2026-01-08', { season_id: 's-unknown' }),
    ];
    brackets.current = [
      { bracketId: 'b-fall', seasonId: 's-fall', drawable: true },
      { bracketId: 'b-legacy', seasonId: 's-legacy', drawable: false },
    ];
    renderTotals();

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName('Fall 2026 bracket');
    expect(links[0]).toHaveAttribute('href', '/playoffs?season=s-fall&bracket=b-fall');
  });

  // On a 390 px phone a free wrap broke some rows and not others. Every row
  // is now the same two-column grid: season and finish on line 1, division
  // and the bracket link on line 2. Long names wrap; nothing truncates.
  it('lays out every row the same way, with or without a bracket link', () => {
    finishes.current = [
      finish(1, 'Fall 2026', '2026-10-01', { season_id: 's-fall' }),
      finish(2, 'Summer 2 2025', '2025-07-24', {
        season_id: 's-sum',
        division_name: 'Intermediate High',
      }),
    ];
    brackets.current = [{ bracketId: 'b-fall', seasonId: 's-fall', drawable: true }];
    renderTotals();

    expect(rows()).toEqual([
      'Fall 2026 | Champion | Competitive | Bracket',
      'Summer 2 2025 | Runner-up | Intermediate High',
    ]);
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    for (const item of items) {
      expect(item).toHaveClass('grid', 'grid-cols-[minmax(0,1fr)_auto]');
      expect(item.querySelector('.truncate')).toBeNull();
    }
    expect(screen.getByRole('link', { name: 'Fall 2026 bracket' })).toHaveClass(
      'hit-area-44',
      'justify-self-end'
    );
  });

  it('says "No playoff finishes yet." when the totals carry no finish list at all', () => {
    // A cached or older totals object can lack the list.
    finishes.current = null as unknown as PlayoffFinish[];
    renderTotals();

    expect(screen.getByText('No playoff finishes yet.')).toBeInTheDocument();
  });

  it('lists finishes saved before they named their season, without a bracket link', () => {
    finishes.current = [
      finish(1, 'Fall 2024', '2024-09-03', { season_id: null }),
      finish(2, 'Spring 2024', '2024-03-04', { season_id: undefined }),
    ];
    brackets.current = [{ bracketId: 'b-1', seasonId: 'season-Fall 2024', drawable: true }];
    renderTotals();

    expect(rows()).toHaveLength(2);
    expect(screen.getByText('Fall 2024')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /bracket/ })).not.toBeInTheDocument();
    const duplicateKeyWarning = errorSpy.mock.calls.find((call: unknown[]) =>
      String(call[0] ?? '').includes('Encountered two children with the same key')
    );
    expect(duplicateKeyWarning).toBeUndefined();
  });

  it('does not warn about duplicate keys when finishes share division and rank', () => {
    finishes.current = [
      finish(2, 'Spring 2024', '2024-03-04'),
      finish(2, 'Fall 2024', '2024-09-03'),
    ];
    renderTotals();

    const duplicateKeyWarning = errorSpy.mock.calls.find((call: unknown[]) =>
      String(call[0] ?? '').includes('Encountered two children with the same key')
    );
    expect(duplicateKeyWarning).toBeUndefined();
    expect(rows()).toHaveLength(2);
  });
});
