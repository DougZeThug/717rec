import { fireEvent, render, screen } from '@testing-library/react';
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
    rerender(
      <table>
        <tbody>
          <SeasonRow season={baseSeason} isExpanded onToggle={onToggle} />
        </tbody>
      </table>
    );
    expect(screen.getByText('vs Competitive')).toBeInTheDocument();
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
    const link = screen.getByRole('link', { name: 'Place under review, Spring 2025 bracket' });
    expect(link).toHaveAttribute('href', '/playoffs?season=s1&bracket=b1');
    onToggle.mockClear();
    fireEvent.click(link);
    expect(onToggle).not.toHaveBeenCalled();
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
    expect(screen.getByText('Playoff Journeys')).toBeInTheDocument();
  });

  it('selects trend color classes for improving/declining/flat', () => {
    const mk = (trend: TeamAdvancedStats['powerScoreTrend']): TeamAdvancedStats => ({
      seasons: [baseSeason],
      bestSeason: baseSeason,
      worstSeason: null,
      averagePowerScore: 1550,
      powerScoreTrend: trend,
      bestDivisionTier: null,
      worstDivisionTier: null,
    });
    const { rerender } = render(<TeamAdvancedStatsSummaryCards advancedStats={mk('improving')} />);
    expect(screen.getByText('improving')).toHaveClass('text-emerald-700');
    rerender(<TeamAdvancedStatsSummaryCards advancedStats={mk('declining')} />);
    expect(screen.getByText('declining')).toHaveClass('text-red-600');
    rerender(<TeamAdvancedStatsSummaryCards advancedStats={mk('stable')} />);
    expect(screen.getByText('stable')).toHaveClass('text-muted-foreground');
    // The other three card icons take the label grey, not blue, amber or yellow.
    for (const label of ['Seasons Played', 'Avg Power Score', 'Championships']) {
      expect(screen.getByText(label).previousElementSibling).toHaveClass('text-muted-foreground');
    }
  });
});
