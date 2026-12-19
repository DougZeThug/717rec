import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlayoffFinish } from '@/utils/career/types';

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

const rows = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((li) => li.textContent);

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
      'Summer 2 2026 · Competitive3rd place',
      'Summer 1 2026 · CompetitiveChampion',
      'Fall 2025 · Competitive4th place',
      'Spring 2025 · CompetitiveRunner-up',
      'Fall 2024 · CompetitiveRunner-up',
      'Spring 2023 · IntermediateChampion',
      'Spring 2022 · Intermediate4th place',
      'Fall 2021 · Intermediate3rd place',
      'Spring 2020 · IntermediateRunner-up',
      'Fall 2019 · CompetitiveChampion',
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
    expect(labels.filter((text) => text?.endsWith('Champion'))).toHaveLength(
      totalsExtra.championships
    );
    expect(labels).toEqual([
      'Fall 2025 · CompetitiveChampion',
      'Summer 2 2025 · CompetitiveChampion',
      'Spring 2025 · CompetitiveRunner-up',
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
