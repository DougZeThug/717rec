import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { TeamAdvancedStats } from '@/hooks/teams/seasonBreakdown';
import type { SeasonBreakdown } from '@/types/teamAdvancedStats';

import { SeasonRow } from '../SeasonRow';
import { TeamAdvancedStatsInsightsTab } from '../TeamAdvancedStatsInsightsTab';
import { TeamAdvancedStatsSummaryCards } from '../TeamAdvancedStatsSummaryCards';

const baseSeason: SeasonBreakdown = {
  seasonId: 's1',
  seasonName: 'Spring 2025',
  divisionName: 'Competitive',
  matchWins: 8,
  matchLosses: 2,
  winPct: 80,
  gameWins: 20,
  gameLosses: 8,
  gameWinPct: 71,
  sos: 1,
  powerScore: 1550,
  playoffWins: 2,
  playoffLosses: 1,
  playoffRank: 2,
  isTiedPlace: false,
  isPlaceUnderReview: false,
  bracketHref: null,
  isChampion: false,
  isRunnerUp: true,
  isTop3: true,
  sweeps: 3,
  sweepRate: 0.3,
  closeWins: 2,
  closeLosses: 1,
  clutchFactor: 0.66,
  divisionRecords: {
    competitive: { wins: 4, losses: 2, gameWins: 10, gameLosses: 6 },
    intermediate: { wins: 0, losses: 0, gameWins: 0, gameLosses: 0 },
    recreational: { wins: 0, losses: 0, gameWins: 0, gameLosses: 0 },
  },
};

describe('Team advanced stats refactor behavior', () => {
  const onToggle = vi.fn();

  it('season row expands/collapses division records', () => {
    const { rerender } = render(
      <table>
        <tbody>
          <SeasonRow season={baseSeason} isExpanded={false} onToggle={onToggle} />
        </tbody>
      </table>
    );
    expect(screen.queryByText('vs Competitive')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spring 2025' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    rerender(
      <table>
        <tbody>
          <SeasonRow season={baseSeason} isExpanded onToggle={onToggle} />
        </tbody>
      </table>
    );
    expect(screen.getByText('vs Competitive')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spring 2025' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });

  it('does not toggle for non-expandable rows', () => {
    const nonExpandableSeason: SeasonBreakdown = {
      ...baseSeason,
      seasonId: 's-no-divisions',
      divisionRecords: {
        competitive: { wins: 0, losses: 0, gameWins: 0, gameLosses: 0 },
        intermediate: { wins: 0, losses: 0, gameWins: 0, gameLosses: 0 },
        recreational: { wins: 0, losses: 0, gameWins: 0, gameLosses: 0 },
      },
    };
    const nonExpandableToggle = vi.fn();
    render(
      <table>
        <tbody>
          <SeasonRow
            season={nonExpandableSeason}
            isExpanded={false}
            onToggle={nonExpandableToggle}
          />
        </tbody>
      </table>
    );
    fireEvent.click(screen.getByText('Spring 2025'));
    expect(nonExpandableToggle).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  const renderRow = (extra: Partial<SeasonBreakdown>) =>
    render(
      <MemoryRouter>
        <table>
          <tbody>
            <SeasonRow
              season={{ ...baseSeason, isRunnerUp: false, isTop3: false, ...extra }}
              isExpanded={false}
              onToggle={onToggle}
            />
          </tbody>
        </table>
      </MemoryRouter>
    );

  // jsdom has no screen width, so both the phone line and the wide column are
  // here. Each is read on its own; the classes say which width shows it.
  const phoneLine = () => screen.queryByText(/^Playoffs · /);

  it('writes the playoff place and record under the season name below lg', () => {
    renderRow({ playoffRank: 5, isTiedPlace: true, playoffWins: 3, playoffLosses: 2 });
    expect(phoneLine()).toHaveTextContent(/^Playoffs · T5 · 3-2$/);
    expect(phoneLine()).toHaveClass('lg:hidden');
    expect(screen.getByText('T5').closest('td')).toHaveClass('hidden', 'lg:table-cell');
  });

  it.each([
    ['a place of its own', { playoffRank: 4 }, 'Playoffs · #4 · 2-1'],
    [
      'playoffs that still run',
      { playoffRank: null, playoffWins: 1, playoffLosses: 0 },
      'Playoffs · 1-0',
    ],
    [
      'an old season with a place and no playoff matches stored',
      { playoffRank: 3, playoffWins: 0, playoffLosses: 0 },
      'Playoffs · #3',
    ],
  ])('writes the phone line for %s', (_case, extra, text) => {
    renderRow(extra);
    expect(phoneLine()?.textContent).toBe(text);
  });

  it('has no phone line for a team that was not in the playoffs', () => {
    renderRow({ playoffRank: null, playoffWins: 0, playoffLosses: 0 });
    expect(phoneLine()).not.toBeInTheDocument();
  });

  it('writes a shared place as T5 and a place of its own as #4', () => {
    const { unmount } = renderRow({ playoffRank: 5, isTiedPlace: true });
    expect(screen.getByText('T5')).toBeInTheDocument();
    unmount();
    renderRow({ playoffRank: 4 });
    expect(screen.getByText('#4')).toBeInTheDocument();
  });

  it('shows the record and the bracket link when the place is under review', () => {
    renderRow({
      playoffRank: null,
      playoffWins: 3,
      playoffLosses: 2,
      isPlaceUnderReview: true,
      bracketHref: '/playoffs?season=s1&bracket=b1',
    });
    expect(screen.getByText('3-2')).toBeInTheDocument();
    // One link in the wide column, one in the phone line; never both on screen.
    const links = screen.getAllByRole('link', { name: 'Place under review, Spring 2025 bracket' });
    expect(links).toHaveLength(2);
    onToggle.mockClear();
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/playoffs?season=s1&bracket=b1');
      fireEvent.click(link);
    }
    expect(onToggle).not.toHaveBeenCalled();

    const line = phoneLine() as HTMLElement;
    expect(line).toHaveTextContent('Playoffs · 3-2');
    expect(within(line).getByRole('link')).toHaveClass('hit-area-44');
  });

  it('says Place under review without a link when there is no single bracket', () => {
    renderRow({ playoffRank: null, isPlaceUnderReview: true, bracketHref: null });
    expect(within(phoneLine() as HTMLElement).getByText('Place under review')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('toggles once per press: by click, Enter and Space on the name, and by a row click', async () => {
    const user = userEvent.setup();
    renderRow({});
    onToggle.mockClear();
    const button = screen.getByRole('button', { name: 'Spring 2025' });
    expect(button).toHaveClass('hit-area-44');

    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onToggle).toHaveBeenCalledTimes(1);
    await user.keyboard(' ');
    expect(onToggle).toHaveBeenCalledTimes(2);

    onToggle.mockClear();
    await user.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);

    onToggle.mockClear();
    await user.click(screen.getByText('8-2'));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, '0 sweeps'],
    [1, '1 sweep'],
    [3, '3 sweeps'],
  ])('counts %i as "%s"', (sweeps, text) => {
    renderRow({ sweeps });
    expect(screen.getByText(/^\s?sweeps?$/).parentElement?.textContent).toBe(text);
  });

  it('shows only the record while the playoffs still run, and a dash for a team not there', () => {
    const { unmount } = renderRow({ playoffRank: null, playoffWins: 1, playoffLosses: 0 });
    expect(screen.getByText('1-0')).toBeInTheDocument();
    expect(screen.queryByText('Place under review')).not.toBeInTheDocument();
    unmount();
    renderRow({ playoffRank: null, playoffWins: 0, playoffLosses: 0 });
    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('keeps a season with no place in Playoff Journeys when the team played', () => {
    render(
      <TeamAdvancedStatsInsightsTab
        advancedStats={{
          seasons: [
            { ...baseSeason, playoffRank: null, isRunnerUp: false, isPlaceUnderReview: true },
          ],
          bestSeason: null,
          worstSeason: null,
          averagePowerScore: 1550,
          powerScoreTrend: 'stable',
          powerScoreTrendCounts: null,
          bestDivisionTier: null,
          worstDivisionTier: null,
        }}
      />
    );
    expect(screen.getByText('Playoff Journeys')).toBeInTheDocument();
    expect(screen.getByText('2-1 · Place under review')).toBeInTheDocument();
  });

  it('conditionally renders insights blocks', () => {
    const noInsights: TeamAdvancedStats = {
      seasons: [{ ...baseSeason, playoffRank: null, isRunnerUp: false }],
      bestSeason: null,
      worstSeason: null,
      averagePowerScore: 1550,
      powerScoreTrend: 'stable',
      powerScoreTrendCounts: null,
      bestDivisionTier: null,
      worstDivisionTier: null,
    };
    const { rerender } = render(<TeamAdvancedStatsInsightsTab advancedStats={noInsights} />);
    expect(screen.queryByText('Strongest Against')).not.toBeInTheDocument();
    expect(screen.queryByText('Playoff Journeys')).not.toBeInTheDocument();

    const withInsights: TeamAdvancedStats = {
      ...noInsights,
      seasons: [
        baseSeason,
        {
          ...baseSeason,
          seasonId: 's2',
          seasonName: 'Fall 2025',
          playoffRank: 1,
          isChampion: true,
          isRunnerUp: false,
        },
      ],
      bestDivisionTier: 'competitive',
      worstDivisionTier: 'intermediate',
    };
    rerender(<TeamAdvancedStatsInsightsTab advancedStats={withInsights} />);
    expect(screen.getByText('Strongest Against')).toBeInTheDocument();
    expect(screen.getByText('Toughest Matchup')).toBeInTheDocument();
    // Playoff Journeys names the titles; there is no second list of them.
    expect(screen.getByText('Playoff Journeys')).toBeInTheDocument();
    expect(screen.getByText('Champion')).toBeInTheDocument();
    expect(screen.getByText('Runner-up')).toBeInTheDocument();
    expect(screen.queryByText('Championship History')).not.toBeInTheDocument();
  });

  it('selects trend color classes for improving/declining/flat', () => {
    const mk = (trend: TeamAdvancedStats['powerScoreTrend']): TeamAdvancedStats => ({
      seasons: [baseSeason],
      bestSeason: baseSeason,
      worstSeason: null,
      averagePowerScore: 1550,
      powerScoreTrend: trend,
      powerScoreTrendCounts: { recent: 4, previous: 5 },
      bestDivisionTier: null,
      worstDivisionTier: null,
    });
    const { rerender } = render(<TeamAdvancedStatsSummaryCards advancedStats={mk('improving')} />);
    expect(screen.getByText('Improving')).toHaveClass('text-emerald-700');
    rerender(<TeamAdvancedStatsSummaryCards advancedStats={mk('declining')} />);
    expect(screen.getByText('Declining')).toHaveClass('text-red-600');
    rerender(<TeamAdvancedStatsSummaryCards advancedStats={mk('stable')} />);
    expect(screen.getByText('Stable')).toHaveClass('text-muted-foreground');
    // The other three card icons take the label grey, not blue, amber or yellow.
    for (const label of ['Seasons Played', 'Avg Power Score', 'Championships']) {
      expect(screen.getByText(label).previousElementSibling).toHaveClass('text-muted-foreground');
    }
  });

  const trendCard = (extra: Partial<TeamAdvancedStats>) => {
    render(
      <TeamAdvancedStatsSummaryCards
        advancedStats={{
          seasons: [baseSeason],
          bestSeason: null,
          worstSeason: null,
          averagePowerScore: 70,
          powerScoreTrend: 'improving',
          powerScoreTrendCounts: null,
          bestDivisionTier: null,
          worstDivisionTier: null,
          ...extra,
        }}
      />
    );
    return screen.getByText('Long-term Power').closest('.paper-panel') as HTMLElement;
  };

  it('says which seasons the long-term trend compares, with their real counts', () => {
    const card = trendCard({ powerScoreTrendCounts: { recent: 4, previous: 5 } });
    expect(within(card).getByText('Improving')).toBeInTheDocument();
    expect(within(card).getByText('Last 4 vs previous 5 seasons')).toBeInTheDocument();
  });

  it('writes one previous season in the singular', () => {
    const card = trendCard({ powerScoreTrendCounts: { recent: 1, previous: 1 } });
    expect(within(card).getByText('Last 1 vs previous 1 season')).toBeInTheDocument();
  });

  it('asks for 2 seasons instead of calling one season stable', () => {
    const card = trendCard({ powerScoreTrend: 'stable', powerScoreTrendCounts: null });
    expect(within(card).getByText('Needs 2 seasons')).toBeInTheDocument();
    expect(within(card).queryByText('Stable')).not.toBeInTheDocument();
    expect(within(card).queryByText(/^Last/)).not.toBeInTheDocument();
  });

  it('gives no average while its only Power Score is from before a corrected result', () => {
    trendCard({
      averagePowerScore: null,
      seasons: [
        { ...baseSeason, powerScore: null, correction: { hasRecord: true, hasGames: true } },
      ],
    });
    const average = screen.getByText('Avg Power Score').closest('.paper-panel');
    expect(average).toHaveTextContent('Under review');
    expect(average).not.toHaveTextContent('0.0');
  });
});
