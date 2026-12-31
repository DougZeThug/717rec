import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TeamTotals from '../TeamTotals';

const { mockUseTeamTotals } = vi.hoisted(() => ({ mockUseTeamTotals: vi.fn() }));
const league = vi.hoisted(() => ({ percentiles: null as unknown }));

vi.mock('@/hooks/career/useTeamTotalsComputed', () => ({
  useTeamTotalsComputed: () => mockUseTeamTotals(),
}));
// The Playoff History list reads the team's brackets; no network here.
vi.mock('@/hooks/history/useTeamPlayoffBrackets', () => ({
  useTeamPlayoffBrackets: () => ({ data: undefined }),
}));
vi.mock('@/hooks/useLeaguePercentiles', () => ({
  useLeaguePercentiles: () => ({ getTeamPercentiles: () => league.percentiles }),
}));

beforeEach(() => {
  league.percentiles = null;
});

type Record = { wins: number; losses: number };

const totalsWith = (
  competitive: Record,
  intermediate: Record = { wins: 0, losses: 0 },
  recreational: Record = { wins: 0, losses: 0 }
) => ({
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
    division_records: { competitive, intermediate, recreational },
    playoff_finishes: [],
  },
});

describe('TeamTotals division win percentage colour', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Each band reads on both themes: a darker shade for light, a lighter one for dark.
  it.each([
    [{ wins: 7, losses: 3 }, '70%', 'text-emerald-700', 'dark:text-emerald-400'],
    [{ wins: 5, losses: 5 }, '50%', 'text-blue-600', 'dark:text-blue-400'],
    [{ wins: 4, losses: 6 }, '40%', 'text-yellow-700', 'dark:text-yellow-400'],
    [{ wins: 1, losses: 9 }, '10%', 'text-red-600', 'dark:text-red-400'],
  ])('colours a %o record as %s: %s on light, %s on dark', (record, pct, light, dark) => {
    mockUseTeamTotals.mockReturnValue(totalsWith(record));
    render(<TeamTotals teamId="team-1" standalone />);

    expect(screen.getByText(pct)).toHaveClass(light, dark);
  });
});

// The career tiles carry no icons: the label names the number. Plain counts
// print in ink; only meaning colours (Power Score tier, sweep rate, SOS) stay.
describe('TeamTotals career tile colours', () => {
  it('prints the plain tiles in ink with no icon', () => {
    const result = totalsWith({ wins: 1, losses: 0 });
    mockUseTeamTotals.mockReturnValue({
      ...result,
      totals: { ...result.totals, career_clutch_game3s: 4, career_clutch_wins: 3 },
    });
    render(<TeamTotals teamId="team-1" standalone />);

    const value = (label: string) =>
      screen.getByText(label).closest('span.text-xs')?.nextElementSibling;
    for (const label of [
      'Career Record',
      'Career Games',
      'Playoff Record',
      'Championships',
      'Runner-ups',
      'Career Clutch Win %',
    ]) {
      expect(value(label)).toHaveClass('text-foreground');
      expect(value(label)?.querySelector('svg')).toBeNull();
    }
    expect(value('Career Clutch Win %')).not.toHaveClass('text-purple-500');
  });

  // Headline numbers print large in poster type; the rest stay small mono.
  it('prints the record, titles and Power Score larger than the other tiles', () => {
    mockUseTeamTotals.mockReturnValue(totalsWith({ wins: 1, losses: 0 }));
    render(<TeamTotals teamId="team-1" standalone />);

    const value = (label: string) =>
      screen.getByText(label).closest('span.text-xs')?.nextElementSibling;
    for (const label of ['Career Record', 'Championships', 'Career Power Score']) {
      expect(value(label)).toHaveClass('paper-num', 'sm:text-2xl');
    }
    for (const label of ['Career Games', 'Playoff Record', 'Runner-ups', 'Career SOS']) {
      expect(value(label)).toHaveClass('text-base');
      expect(value(label)).not.toHaveClass('paper-num');
    }
  });

  // "Championships" is wider than a third of a 320px phone and ran into
  // "Career Power Score". The phone prints "Titles"; the full word is kept for
  // screen readers and shows from 640px (sm).
  it('prints Titles on a phone and Championships from sm, with the full word for screen readers', () => {
    mockUseTeamTotals.mockReturnValue(totalsWith({ wins: 1, losses: 0 }));
    render(<TeamTotals teamId="team-1" standalone />);

    const short = screen.getByText('Titles');
    expect(short).toHaveClass('sm:hidden');
    expect(short).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Championships')).toHaveClass('sr-only', 'sm:not-sr-only');
  });

  // Caps are for section titles. A label above a number stays quiet.
  it('prints the tile labels in sentence case and the section titles in caps', () => {
    mockUseTeamTotals.mockReturnValue(totalsWith({ wins: 1, losses: 0 }));
    render(<TeamTotals teamId="team-1" standalone />);

    expect(screen.getByText('Career Record')).toHaveClass('text-muted-foreground');
    expect(screen.getByText('Career Record')).not.toHaveClass('paper-caps');
    expect(screen.getByText('Career Record')).not.toHaveClass('uppercase');
    expect(screen.getByText('Records by Division')).toHaveClass('paper-caps');
  });
});

// Three division cards in one row were cut at 320 px. One column on a phone,
// three from 640 px up (sm).
describe('TeamTotals records by division layout', () => {
  it('stacks the division cards in one column below 640 px', () => {
    mockUseTeamTotals.mockReturnValue(
      totalsWith({ wins: 7, losses: 3 }, { wins: 5, losses: 5 }, { wins: 4, losses: 6 })
    );
    render(<TeamTotals teamId="team-1" standalone />);

    const grid = screen.getByText('Competitive').closest('.grid');
    expect(grid).toHaveClass('grid-cols-1', 'sm:grid-cols-3');
    expect(grid).not.toHaveClass('grid-cols-3');
  });

  it('says which games each card counts', () => {
    mockUseTeamTotals.mockReturnValue(totalsWith({ wins: 7, losses: 3 }));
    render(<TeamTotals teamId="team-1" standalone />);

    expect(
      screen.getByText(
        "Regular season by the opponent's division, playoffs by the bracket. Byes don't count."
      )
    ).toBeInTheDocument();
  });

  // The division name already says which division; no coloured icon repeats it.
  it('names each division with no coloured icon', () => {
    mockUseTeamTotals.mockReturnValue(
      totalsWith({ wins: 7, losses: 3 }, { wins: 5, losses: 5 }, { wins: 4, losses: 6 })
    );
    render(<TeamTotals teamId="team-1" standalone />);

    const grid = screen.getByText('Competitive').closest('.grid');
    expect(grid?.querySelector('svg')).toBeNull();
    expect(screen.getByText('Intermediate')).toBeInTheDocument();
    expect(screen.getByText('Recreational')).toBeInTheDocument();
  });
});

describe('TeamTotals loading and empty states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ['on its own', true],
    ['inside its section', false],
  ])('shows placeholders while the totals load %s', (_label, standalone) => {
    mockUseTeamTotals.mockReturnValue({ isLoading: true, totals: null });
    const { container } = render(
      <MemoryRouter>
        <TeamTotals teamId="team-1" standalone={standalone} />
      </MemoryRouter>
    );

    // The section starts closed, so open it to see what it holds.
    if (!standalone) fireEvent.click(screen.getByRole('button', { name: /career statistics/i }));

    // Four placeholder blocks of two bars each, whichever way it is wrapped.
    expect(container.querySelectorAll('.h-4.w-20')).toHaveLength(4);
    expect(screen.queryByText('No career statistics available')).not.toBeInTheDocument();
  });

  it('says there are no career statistics when the team has none, on its own', () => {
    mockUseTeamTotals.mockReturnValue({ isLoading: false, totals: null });
    render(<TeamTotals teamId="team-1" standalone />);

    expect(screen.getByText('No career statistics available')).toBeInTheDocument();
  });
  it('says there are no career statistics inside its section too', () => {
    mockUseTeamTotals.mockReturnValue({ isLoading: false, totals: null });
    render(
      <MemoryRouter>
        <TeamTotals teamId="team-1" />
      </MemoryRouter>
    );

    // The section starts closed, so open it to read what it says.
    fireEvent.click(screen.getByRole('button', { name: /career statistics/i }));

    expect(screen.getByText('No career statistics available')).toBeInTheDocument();
  });
});

// The team's league rank sits beside its record, Power Score and SOS.
describe('TeamTotals league ranks', () => {
  const rank = (n: number) => ({ value: 0, percentile: 0, rank: n, total: 10 });

  beforeEach(() => {
    league.percentiles = { winPercentage: rank(1), powerScore: rank(2), sos: rank(3) };
  });

  it('shows the rank beside the record, Power Score and SOS', () => {
    const result = totalsWith({ wins: 3, losses: 1 });
    mockUseTeamTotals.mockReturnValue({
      ...result,
      totals: { ...result.totals, career_match_wins: 3, career_match_losses: 1, career_sos: 0.55 },
    });
    render(<TeamTotals teamId="team-1" standalone />);

    const value = (label: string) => screen.getByText(label).nextElementSibling as HTMLElement;
    expect(value('Career Record')).toHaveTextContent('1st of 10 current teams in Win %');
    expect(value('Career Power Score')).toHaveTextContent('2nd of 10 current teams in Power Score');
    expect(value('Career SOS')).toHaveTextContent('0.550');
    expect(value('Career SOS')).toHaveTextContent(
      '3rd of 10 current teams in Strength of Schedule'
    );
  });

  it('writes the Power Score rank out in a line under the number', () => {
    mockUseTeamTotals.mockReturnValue(totalsWith({ wins: 3, losses: 1 }));
    const { unmount } = render(<TeamTotals teamId="team-1" standalone />);

    // The pill already tells a screen reader, so this copy is for the eye only.
    const line = screen.getByText('2nd of 10 current teams');
    expect(line).toHaveAttribute('aria-hidden', 'true');
    expect(line.parentElement).toHaveTextContent('Career Power Score');
    unmount();

    // A team that was never ranked, or a past team, has no line.
    league.percentiles = {
      winPercentage: rank(1),
      powerScore: { value: 0, percentile: 0, rank: 0, total: 0 },
      sos: rank(3),
    };
    const { unmount: unmountUnranked } = render(<TeamTotals teamId="team-1" standalone />);
    expect(screen.queryByText(/^\d+\w+ of \d+ current teams$/)).not.toBeInTheDocument();
    unmountUnranked();
    league.percentiles = null;
    render(<TeamTotals teamId="team-1" standalone />);
    expect(screen.queryByText(/current teams/)).not.toBeInTheDocument();
  });

  // With no matches there is no schedule to rank, so SOS reads N/A alone.
  it('gives no SOS rank before the first match', () => {
    mockUseTeamTotals.mockReturnValue(totalsWith({ wins: 0, losses: 0 }));
    render(<TeamTotals teamId="team-1" standalone />);

    const sos = screen.getByText('Career SOS').nextElementSibling as HTMLElement;
    expect(sos).toHaveTextContent(/^N\/A$/);
    expect(screen.getByText('Career Record').nextElementSibling).toHaveTextContent('1st');
  });
});

describe('TeamTotals sweep count', () => {
  it.each([
    [0, '0 sweeps / 4 matches'],
    [1, '1 sweep / 4 matches'],
    [2, '2 sweeps / 4 matches'],
  ])('writes %i as "%s"', (sweeps, text) => {
    const result = totalsWith({ wins: 3, losses: 1 });
    mockUseTeamTotals.mockReturnValue({
      ...result,
      totals: {
        ...result.totals,
        career_match_wins: 3,
        career_match_losses: 1,
        career_sweeps: sweeps,
      },
    });
    render(<TeamTotals teamId="team-1" standalone />);

    expect(screen.getByText(text)).toBeInTheDocument();
  });
});

describe('TeamTotals inside its section', () => {
  it('starts closed and shows the career numbers when opened', () => {
    const result = totalsWith({ wins: 7, losses: 3 });
    mockUseTeamTotals.mockReturnValue({
      ...result,
      totals: { ...result.totals, career_match_wins: 7, career_match_losses: 3 },
    });
    render(
      <MemoryRouter>
        <TeamTotals teamId="team-1" />
      </MemoryRouter>
    );

    expect(screen.queryByText('Career Record')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /career statistics/i }));

    expect(screen.getByText('Career Record').nextElementSibling).toHaveTextContent('7-3');
    expect(screen.getByText('Records by Division')).toBeInTheDocument();
  });
});

describe('TeamTotals while a corrected result leaves figures open', () => {
  it('says so in those tiles and keeps the known ones', () => {
    const result = totalsWith({ wins: 1, losses: 0 });
    mockUseTeamTotals.mockReturnValue({
      ...result,
      totals: {
        ...result.totals,
        career_match_wins: 8,
        career_match_losses: 3,
        career_power_score: 64.2,
        in_review: { careerPowerScore: { low: 60, high: 64.2 } },
      },
    });
    render(<TeamTotals teamId="team-1" standalone />);

    expect(screen.getAllByText('Under review')).toHaveLength(1);
    expect(screen.queryByText('64.2')).not.toBeInTheDocument();
    expect(screen.getByText('8-3')).toBeInTheDocument();
  });
});
