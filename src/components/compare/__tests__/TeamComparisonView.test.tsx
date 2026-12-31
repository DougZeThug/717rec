import { render as renderPlain, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { TeamComparisonView } from '@/components/compare/TeamComparisonView';
import type { TeamPercentiles } from '@/hooks/useLeaguePercentiles';
import type { TeamComparisonSide } from '@/hooks/useTeamComparison';
import type { PercentileResult } from '@/utils/percentileUtils';

// Each team on the ticket is a link.
const render = (ui: ReactElement) => renderPlain(ui, { wrapper: MemoryRouter });

beforeAll(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

type Record2 = { wins: number; losses: number };

const UNMEASURED: PercentileResult = { value: 0, percentile: 0, rank: 0, total: 0 };

const ranked = (rank: number): PercentileResult => ({
  value: rank,
  percentile: 90,
  rank,
  total: 12,
});

/** Distinct ranks per stat, so each badge can be told apart on screen. */
const allRanked = (overrides: Partial<TeamPercentiles> = {}): TeamPercentiles => ({
  winPercentage: ranked(1),
  gameWinPercentage: ranked(2),
  powerScore: ranked(3),
  sos: ranked(4),
  sweepRate: ranked(5),
  championships: ranked(6),
  playoffWinPercentage: ranked(7),
  ...overrides,
});

interface SideOverrides {
  percentiles?: TeamPercentiles | null;
  playoff?: Record2;
  competitive?: Record2;
  intermediate?: Record2;
  recreational?: Record2;
  career?: Record2;
}

const side = (name: string, o: SideOverrides = {}): TeamComparisonSide => {
  const career = o.career ?? { wins: 10, losses: 5 };
  const playoff = o.playoff ?? { wins: 0, losses: 0 };
  return {
    id: name,
    name,
    logoUrl: null,
    percentiles: o.percentiles ?? null,
    winPct: 0,
    gameWinPct: 0,
    totals: {
      career_match_wins: career.wins,
      career_match_losses: career.losses,
      career_game_wins: 0,
      career_game_losses: 0,
      career_playoff_wins: playoff.wins,
      career_playoff_losses: playoff.losses,
      championships: 0,
      runner_ups: 0,
      career_power_score: 0,
      career_sweep_rate: 0,
      career_sweeps: 0,
      career_sos: 0,
      division_records: {
        competitive: o.competitive ?? { wins: 0, losses: 0 },
        intermediate: o.intermediate ?? { wins: 0, losses: 0 },
        recreational: o.recreational ?? { wins: 0, losses: 0 },
      },
    },
  };
};

/** The winning side of a row is the one drawn in the primary colour. */
const isMarkedAhead = (text: string) => screen.getByText(text).className.includes('text-primary');

describe('TeamComparisonView record rows', () => {
  // Ranking on the wins alone read "3" against "2" and marked the 3-9 team
  // ahead. The row shows a record, so it is judged as one.
  it('marks 2-0 ahead of 3-9 on the playoff record', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha', { career: { wins: 10, losses: 5 }, playoff: { wins: 2, losses: 0 } })}
        team2={side('Beta', { career: { wins: 20, losses: 1 }, playoff: { wins: 3, losses: 9 } })}
        headToHead={null}
      />
    );

    expect(isMarkedAhead('2-0')).toBe(true);
    expect(isMarkedAhead('3-9')).toBe(false);
  });

  it('marks 4-0 ahead of 5-20 on a division record', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha', {
          career: { wins: 10, losses: 5 },
          competitive: { wins: 4, losses: 0 },
        })}
        team2={side('Beta', {
          career: { wins: 20, losses: 1 },
          competitive: { wins: 5, losses: 20 },
        })}
        headToHead={null}
      />
    );

    expect(isMarkedAhead('4-0')).toBe(true);
    expect(isMarkedAhead('5-20')).toBe(false);
  });

  // A team that has not played in a tier rates 0, so it does not win the row.
  it('does not mark an unplayed tier ahead of a losing one', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha', {
          career: { wins: 10, losses: 5 },
          intermediate: { wins: 0, losses: 0 },
        })}
        team2={side('Beta', {
          career: { wins: 20, losses: 1 },
          intermediate: { wins: 1, losses: 3 },
        })}
        headToHead={null}
      />
    );

    expect(isMarkedAhead('1-3')).toBe(true);
  });

  it('leaves neither side marked when two records rate the same', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha', { career: { wins: 10, losses: 5 }, playoff: { wins: 1, losses: 1 } })}
        team2={side('Beta', { career: { wins: 20, losses: 1 }, playoff: { wins: 4, losses: 4 } })}
        headToHead={null}
      />
    );

    expect(isMarkedAhead('1-1')).toBe(false);
    expect(isMarkedAhead('4-4')).toBe(false);
  });
});

describe('TeamComparisonView match record', () => {
  // The career record used to sit under each team's name, over the cards.
  it('is the first row of the career card, marked by win rate and not by wins', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha', { career: { wins: 9, losses: 1 } })}
        team2={side('Beta', { career: { wins: 82, losses: 72 } })}
        headToHead={null}
      />
    );

    const header = screen.getByRole('heading', { name: 'Career Statistics' }).parentElement;
    expect(header).toHaveTextContent('Career StatisticsAlphaBeta');
    expect(header?.nextElementSibling).toHaveTextContent('9-1Match Record82-72');
    expect(isMarkedAhead('9-1')).toBe(true);
    expect(isMarkedAhead('82-72')).toBe(false);
  });

  it('reads 0-0 for a team with no totals', () => {
    render(
      <TeamComparisonView
        team1={{ ...side('Alpha'), totals: null }}
        team2={side('Beta', { career: { wins: 1, losses: 3 } })}
        headToHead={null}
      />
    );

    expect(isMarkedAhead('1-3')).toBe(true);
    expect(screen.getAllByText('0-0').length).toBeGreaterThan(0);
  });
});

describe('TeamComparisonView percentile badges', () => {
  // Sweep rate, the playoff record and the championship count each had a
  // percentile worked out on every page load and shown on no screen at all.
  it('badges the sweep rate, the playoff record and the championships', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha', { percentiles: allRanked() })}
        team2={side('Beta')}
        headToHead={null}
      />
    );

    expect(screen.getByText('5th')).toBeInTheDocument();
    expect(screen.getByText('7th')).toBeInTheDocument();
    expect(screen.getByText('6th')).toBeInTheDocument();
  });

  // A team with no playoff match is not ranked on playoff win percentage. It
  // gets no badge rather than the bottom one.
  it('shows no playoff badge for a team that has never reached the playoffs', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha', {
          percentiles: allRanked({ playoffWinPercentage: UNMEASURED }),
        })}
        team2={side('Beta')}
        headToHead={null}
      />
    );

    expect(screen.getByText('5th')).toBeInTheDocument();
    expect(screen.queryByText('7th')).not.toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });

  it('shows no badges at all when the league percentiles are unavailable', () => {
    render(<TeamComparisonView team1={side('Alpha')} team2={side('Beta')} headToHead={null} />);

    expect(screen.queryByText('5th')).not.toBeInTheDocument();
    expect(screen.queryByText('6th')).not.toBeInTheDocument();
    expect(screen.queryByText('7th')).not.toBeInTheDocument();
  });
});

describe('TeamComparisonView series', () => {
  const played = {
    team1Wins: 7,
    team2Wins: 5,
    gameWins1: 20,
    gameWins2: 18,
    lastMet: null,
    isFirstMeeting: false,
  };

  it('comes before the career card', () => {
    render(<TeamComparisonView team1={side('Alpha')} team2={side('Beta')} headToHead={played} />);

    const headings = screen.getAllByRole('heading').map((heading) => heading.textContent);
    expect(headings).toEqual([
      'Alpha leads the series',
      'Alpha',
      'Beta',
      'Career Statistics',
      'Playoff Performance',
      'vs Division Tiers',
    ]);
  });

  // "We could not read it" and "they have never played" are different claims.
  // The page used to make the second when only the first was true.
  it('says the record is not loaded, not a first meeting, when the read failed', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha')}
        team2={side('Beta')}
        headToHead={null}
        headToHeadError
      />
    );

    expect(screen.getByRole('heading', { name: 'Series not loaded' })).toBeInTheDocument();
    expect(screen.queryByText(/No decided matches/)).not.toBeInTheDocument();
  });
});

describe('TeamComparisonView when career totals could not be read', () => {
  const h2h = {
    team1Wins: 3,
    team2Wins: 2,
    gameWins1: 9,
    gameWins2: 7,
    lastMet: null,
    isFirstMeeting: false,
  };

  it('says so with a Retry button, in place of the three stat cards', async () => {
    const onRetryTotals = vi.fn();
    render(
      <TeamComparisonView
        team1={side('Alpha')}
        team2={side('Beta')}
        headToHead={h2h}
        totalsError
        onRetryTotals={onRetryTotals}
      />
    );

    expect(screen.getByText("We couldn't load career statistics. Please try again.")).toBeVisible();
    expect(screen.queryByText('Career Statistics')).not.toBeInTheDocument();
    expect(screen.queryByText('Playoff Performance')).not.toBeInTheDocument();
    expect(screen.queryByText('vs Division Tiers')).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: /retry|try again/i }));
    expect(onRetryTotals).toHaveBeenCalledTimes(1);
  });

  it('still shows the series', () => {
    render(
      <TeamComparisonView
        team1={side('Alpha')}
        team2={side('Beta')}
        headToHead={h2h}
        totalsError
        onRetryTotals={vi.fn()}
      />
    );

    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Alpha leads the series' })).toBeInTheDocument();
  });

  it('draws the three stat cards and no error when the reads worked', () => {
    render(<TeamComparisonView team1={side('Alpha')} team2={side('Beta')} headToHead={null} />);

    expect(screen.getByText('Career Statistics')).toBeInTheDocument();
    expect(screen.getByText('Playoff Performance')).toBeInTheDocument();
    expect(screen.getByText('vs Division Tiers')).toBeInTheDocument();
    // Both names stand over the columns of every card, and once on the ticket.
    expect(screen.getAllByText('Alpha')).toHaveLength(4);
    expect(screen.getAllByText('Beta')).toHaveLength(4);
    expect(screen.queryByText(/couldn't load career statistics/i)).not.toBeInTheDocument();
  });
});

describe('TeamComparisonView while a corrected result leaves figures open', () => {
  const NOTE = /A result changed after its season closed/;
  const held = (): TeamComparisonSide => {
    const one = side('Alpha');
    if (!one.totals) throw new Error('no totals');
    one.totals.in_review = { careerPowerScore: { low: 60, high: 70 } };
    return one;
  };

  it('says so on that row alone, and why', () => {
    render(<TeamComparisonView team1={held()} team2={side('Beta')} headToHead={null} />);
    expect(screen.getAllByText('Under review')).toHaveLength(1);
    expect(screen.getByText(NOTE)).toBeInTheDocument();
  });

  it('prints no zero for a title that nobody can say now', () => {
    const [one, two] = [side('Alpha'), side('Beta')];
    if (!one.totals || !two.totals) throw new Error('no totals');
    Object.assign(one.totals, {
      championships: 7,
      in_review: { championships: { low: 7, high: 8 } },
    });
    two.totals.in_review = { championships: { low: 0, high: 1 }, runnerUps: { low: 0, high: 1 } };
    render(<TeamComparisonView team1={one} team2={two} headToHead={null} />);
    expect(screen.getByText('7 or 8')).toBeInTheDocument();
    expect(screen.getAllByText('Under review')).toHaveLength(2);
  });

  it('says nothing when every figure is known', () => {
    render(<TeamComparisonView team1={side('Alpha')} team2={side('Beta')} headToHead={null} />);
    expect(screen.queryByText('Under review')).not.toBeInTheDocument();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });
});
