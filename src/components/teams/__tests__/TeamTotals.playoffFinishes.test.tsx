import { render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TeamTotals from '../TeamTotals';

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
      playoff_finishes: [
        { rank: 2, season_name: 'Spring 2024', division_name: 'Competitive' },
        { rank: 2, season_name: 'Fall 2024', division_name: 'Competitive' },
      ],
    },
  }),
}));

vi.mock('@/hooks/useLeaguePercentiles', () => ({
  useLeaguePercentiles: () => ({ getTeamPercentiles: () => null }),
}));

describe('TeamTotals playoff finishes keys', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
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
});
