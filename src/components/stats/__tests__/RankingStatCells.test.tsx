import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { Ranking } from '@/types';

import { RankingStatCells } from '../RankingStatCells';
import { type StreakPending, StreakPendingContext } from '../streakPending';

const makeRanking = (overrides: Partial<Ranking> = {}): Ranking => ({
  teamId: 'team-1',
  teamName: 'Team One',
  wins: 1,
  losses: 3,
  winPercentage: 0.25,
  gamesWon: 3,
  gamesLost: 6,
  gameWinPercentage: 1 / 3,
  sos: 0.5,
  powerScore: 40,
  headToHead: {},
  closeMatchLosses: 0,
  ...overrides,
});

const renderCells = (ranking: Ranking, streakPending: StreakPending = false) =>
  render(
    <StreakPendingContext.Provider value={streakPending}>
      <table>
        <tbody>
          <tr>
            <RankingStatCells
              ranking={ranking}
              textColor="text-row-colour"
              showDivision={false}
              showRankChange={false}
            />
          </tr>
        </tbody>
      </table>
    </StreakPendingContext.Provider>
  );

/** The Streak cell's visible placeholder (hidden from screen readers). */
const streakPlaceholder = () =>
  screen.getByText('Streak not loaded').parentElement?.querySelector('[aria-hidden="true"]');

const RED_OR_GREEN = /text-(red|green)-/;

describe('RankingStatCells', () => {
  it('colours Win %, Game % and SOS for a team that has played', () => {
    renderCells(makeRanking());
    expect(screen.getByText('25.0%')).toHaveClass('text-red-700');
    expect(screen.getByText('33.3%')).toHaveClass('text-red-700');
    expect(screen.getByText('0.500')).toHaveClass('text-green-800');
  });

  // Off-season: every team is 0-0 with Win % 0.0% and SOS 0.500. Before this
  // fix the whole table showed red and green numbers that meant nothing.
  it('uses the plain row colour when a team has played no matches', () => {
    renderCells(
      makeRanking({
        wins: 0,
        losses: 0,
        winPercentage: 0,
        gamesWon: 0,
        gamesLost: 0,
        gameWinPercentage: 0,
        sos: 0.5,
      })
    );
    const percentages = screen.getAllByText('0.0%');
    expect(percentages).toHaveLength(2);
    for (const cell of [...percentages, screen.getByText('0.500')]) {
      expect(cell).toHaveClass('text-row-colour');
      expect(cell.className).not.toMatch(RED_OR_GREEN);
    }
  });

  it('keeps the same numbers for a team with no matches', () => {
    renderCells(
      makeRanking({ wins: 0, losses: 0, winPercentage: 0, gameWinPercentage: 0, sos: 0.5 })
    );
    expect(screen.getByText('0-0')).toBeInTheDocument();
    expect(screen.getAllByText('0.0%')).toHaveLength(2);
    expect(screen.getByText('0.500')).toBeInTheDocument();
  });

  describe('the Streak cell before the matches arrive', () => {
    it('shows the streak once they have arrived', () => {
      renderCells(makeRanking({ streak: 'W3' }));
      expect(screen.getByText('W3')).toBeInTheDocument();
      expect(screen.queryByText('Streak not loaded')).not.toBeInTheDocument();
    });

    it('pulses while they load, never showing "N/A"', () => {
      renderCells(makeRanking({ streak: 'W3' }), 'loading');
      expect(screen.getByText('Streak not loaded')).toHaveClass('sr-only');
      expect(streakPlaceholder()?.className).toMatch(/animate-/);
      expect(screen.queryByText('N/A')).not.toBeInTheDocument();
      expect(screen.queryByText('W3')).not.toBeInTheDocument();
    });

    // A pulse that never ends looks like loading forever.
    it('stands still once their read failed, with the same screen-reader text', () => {
      renderCells(makeRanking({ streak: 'W3' }), 'failed');
      expect(screen.getByText('Streak not loaded')).toHaveClass('sr-only');
      expect(streakPlaceholder()).toHaveClass('inline-block', 'w-[3ch]', 'bg-muted');
      expect(streakPlaceholder()?.className).not.toMatch(/animate-|paper-skel/);
      expect(screen.queryByText('N/A')).not.toBeInTheDocument();
      expect(screen.queryByText('W3')).not.toBeInTheDocument();
    });
  });
});
