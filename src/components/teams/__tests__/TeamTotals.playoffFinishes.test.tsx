import { render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlayoffFinish } from '@/utils/career/types';

import TeamTotals from '../TeamTotals';

const { finishes } = vi.hoisted(() => ({
  finishes: { current: [] as PlayoffFinish[] },
}));

const twoRunnerUps: PlayoffFinish[] = [
  { rank: 2, season_name: 'Spring 2024', division_name: 'Competitive' },
  { rank: 2, season_name: 'Fall 2024', division_name: 'Competitive' },
];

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
      championships: 0,
      runner_ups: 0,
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

describe('TeamTotals playoff finishes keys', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    finishes.current = twoRunnerUps;
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('does not warn about duplicate keys when finishes share division+rank across seasons', () => {
    const { getAllByText } = render(<TeamTotals teamId="team-1" standalone />);

    const duplicateKeyWarning = errorSpy.mock.calls.find((call: unknown[]) =>
      String(call[0] ?? '').includes('Encountered two children with the same key')
    );
    expect(duplicateKeyWarning).toBeUndefined();

    expect(getAllByText('(Competitive)')).toHaveLength(2);
  });

  // Two #2 finishes in one division read the same without the season.
  it('names the season on each finish, as a square paper tag', () => {
    const { getByText } = render(<TeamTotals teamId="team-1" standalone />);

    const spring = getByText((_, el) => el?.textContent === '#2 · Spring 2024 (Competitive)');
    expect(getByText((_, el) => el?.textContent === '#2 · Fall 2024 (Competitive)')).toHaveClass(
      'paper-tag'
    );
    expect(spring).toHaveClass('paper-tag');
    expect(spring).not.toHaveClass('rounded-full');
  });

  it('prints the section label as paper caps', () => {
    const { getByText } = render(<TeamTotals teamId="team-1" standalone />);

    expect(getByText('Recent Playoff Finishes')).toHaveClass('paper-caps');
  });

  it('shows the 8 newest finishes, newest first, not best rank first', () => {
    // Rank order, the way computeAllTeamsTotals returns it (the Power Score reads this order).
    finishes.current = [
      {
        rank: 1,
        season_name: 'Fall 2019',
        division_name: 'Competitive',
        season_start_date: '2019-09-03',
      },
      {
        rank: 1,
        season_name: 'Summer 1 2026',
        division_name: 'Competitive',
        season_start_date: '2026-05-04',
      },
      {
        rank: 1,
        season_name: 'Spring 2023',
        division_name: 'Intermediate',
        season_start_date: '2023-03-06',
      },
      {
        rank: 2,
        season_name: 'Fall 2024',
        division_name: 'Competitive',
        season_start_date: '2024-09-03',
      },
      {
        rank: 2,
        season_name: 'Spring 2025',
        division_name: 'Competitive',
        season_start_date: '2025-03-10',
      },
      {
        rank: 2,
        season_name: 'Spring 2020',
        division_name: 'Intermediate',
        season_start_date: '2020-03-02',
      },
      {
        rank: 3,
        season_name: 'Summer 2 2026',
        division_name: 'Competitive',
        season_start_date: '2026-07-13',
      },
      {
        rank: 3,
        season_name: 'Fall 2021',
        division_name: 'Intermediate',
        season_start_date: '2021-09-07',
      },
      {
        rank: 4,
        season_name: 'Fall 2025',
        division_name: 'Competitive',
        season_start_date: '2025-09-08',
      },
      {
        rank: 4,
        season_name: 'Spring 2022',
        division_name: 'Intermediate',
        season_start_date: '2022-03-07',
      },
    ];

    const { container } = render(<TeamTotals teamId="team-1" standalone />);

    const tags = Array.from(container.querySelectorAll('.paper-tag')).map((el) => el.textContent);
    expect(tags).toEqual([
      '#3 · Summer 2 2026 (Competitive)',
      '#1 · Summer 1 2026 (Competitive)',
      '#4 · Fall 2025 (Competitive)',
      '#2 · Spring 2025 (Competitive)',
      '#2 · Fall 2024 (Competitive)',
      '#1 · Spring 2023 (Intermediate)',
      '#4 · Spring 2022 (Intermediate)',
      '#3 · Fall 2021 (Intermediate)',
    ]);
  });
});
