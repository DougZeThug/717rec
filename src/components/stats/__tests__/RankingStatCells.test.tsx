import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { Ranking } from '@/types';

import { RankingStatCells } from '../RankingStatCells';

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

const renderCells = (ranking: Ranking) =>
  render(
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
  );

const RED_OR_GREEN = /text-(red|green)-/;

describe('RankingStatCells', () => {
  it('colours Win %, Game % and SOS for a team that has played', () => {
    renderCells(makeRanking());
    expect(screen.getByText('25.0%')).toHaveClass('text-red-700');
    expect(screen.getByText('33.3%')).toHaveClass('text-red-700');
    expect(screen.getByText('0.500')).toHaveClass('text-green-700');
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
});
