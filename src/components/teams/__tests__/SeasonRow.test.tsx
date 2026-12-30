import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { SeasonBreakdown } from '@/types/teamAdvancedStats';

import { SeasonRow } from '../SeasonRow';

const none = { wins: 0, losses: 0 };
const season = {
  seasonId: 'fall',
  seasonName: 'Fall 2026',
  divisionName: 'Competitive',
  matchWins: 7,
  matchLosses: 2,
  winPct: 78,
  gameWins: 15,
  gameLosses: 6,
  gameWinPct: 71,
  powerScore: null,
  playoffWins: 0,
  playoffLosses: 0,
  playoffRank: null,
  divisionRecords: { competitive: none, intermediate: none, recreational: none },
} as unknown as SeasonBreakdown;

const show = (correction: SeasonBreakdown['correction'], powerScore: number | null = null) =>
  render(
    <MemoryRouter>
      <table>
        <tbody>
          <SeasonRow
            season={{ ...season, correction, powerScore }}
            isExpanded={false}
            onToggle={vi.fn()}
          />
        </tbody>
      </table>
    </MemoryRouter>
  );

describe('SeasonRow after a corrected result', () => {
  it('shows the counted record and holds the Power Score back', () => {
    show({ hasRecord: true, hasGames: true });
    expect(screen.getAllByText('7-2').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Under review').length).toBeGreaterThan(0);
  });

  it('shows no record and no percentage that cannot be counted', () => {
    show({ hasRecord: false, hasGames: false });
    expect(screen.queryByText('7-2')).not.toBeInTheDocument();
    expect(screen.queryByText(/78/)).not.toBeInTheDocument();
    expect(screen.queryByText(/71/)).not.toBeInTheDocument();
  });

  it('says nothing about a review for a season that was not corrected', () => {
    show(null, 66);
    expect(screen.getAllByText('7-2').length).toBeGreaterThan(0);
    expect(screen.queryByText('Under review')).not.toBeInTheDocument();
  });
});
