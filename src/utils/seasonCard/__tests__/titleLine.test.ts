import { describe, expect, it } from 'vitest';

import type { CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';

import { readTitleLine } from '../titleLine';

const TEAMS = ['us', 't1', 't2', 't3'].map((id) => ({
  id,
  name: `Team ${id}`,
  logoUrl: null,
  isListed: false,
}));
const FALL: CardSeason = {
  id: 'fall',
  name: 'Fall 2026',
  startDate: '2026-10-01',
  isOver: true,
  divisionName: 'Competitive',
  matchWins: 0,
  matchLosses: 0,
  playoffRank: 1,
  isChampion: true,
  isRunnerUp: false,
};

/** 'W 2-0 t1 finals 1', or without a place for a regular-season match. */
const match = (text: string, index: number): CardMatch => {
  const [result, games, opponentId, group, round] = text.split(' ');
  return {
    id: `m${index}`,
    seasonId: 'fall',
    opponentId,
    result: result as CardMatch['result'],
    games: games.split('-').map(Number) as [number, number],
    date: group ? null : `2026-10-0${index + 1}T23:00:00Z`,
    playoff: group
      ? {
          group,
          round: Number(round),
          position: 1,
          isFinal: group === 'finals',
          bracketId: 'main',
        }
      : null,
  };
};

const lineOf = (
  results: string[],
  {
    season = {},
    seeds = {},
    earlier = 0,
    droppedOut = [],
  }: {
    season?: Partial<CardSeason>;
    seeds?: Record<string, number>;
    earlier?: number;
    droppedOut?: string[];
  } = {}
) => {
  const matches = results.map(match);
  const count = (result: string) => matches.filter((entry) => entry.result === result).length;
  const chosen = { ...FALL, matchWins: count('W'), matchLosses: count('L'), ...season };
  const titles = Array.from({ length: earlier }, (_, index) => ({
    ...FALL,
    id: `s${index}`,
    startDate: `20${10 + index}-04-01`,
  }));
  const source: SeasonCardSource = {
    seasons: [chosen, ...titles],
    season: chosen,
    matches,
    champions: { us: 'Competitive' },
    droppedOut,
    editions: [],
    brackets: {
      main: {
        drawable: true,
        rounds: { winners: [1, 2, 3], losers: [1, 2, 3, 4], finals: [1, 2] },
        seeds,
      },
    },
  };
  return readTitleLine(source, 'us', TEAMS);
};

const RESET = [
  'W 2-0 t2 winners 2',
  'L 0-2 t1 winners 3',
  'W 2-0 t2 losers 4',
  'W 2-0 t1 finals 1',
  'W 2-0 t1 finals 2',
];
const UNBEATEN = ['W 2-0 t2 winners 2', 'W 2-0 t3 winners 3', 'W 2-1 t1 finals 1'];

describe('readTitleLine', () => {
  it('counts the title that took two finals', () => {
    expect(lineOf(RESET, { earlier: 7 })).toEqual({
      kind: 'story',
      text: 'Two finals for title No. 8.',
    });
    expect(lineOf(RESET)).toEqual({ kind: 'story', text: 'Two finals for a first title.' });
  });

  it('prefers the answer to teams that swept this one, then the low seed', () => {
    const seeds = { t1: 1, t2: 2, us: 3, t3: 4 };
    const swept = ['L 0-2 t1', 'L 0-2 t2', 'L 0-2 t3'];
    expect(lineOf([...swept, ...UNBEATEN], { seeds })).toEqual({
      kind: 'story',
      text: 'Swept by all three playoff opponents. Beat all three for the title.',
    });
    // Two of them are named: the line stands alone, away from the card.
    const two = ['L 0-2 t2', 'L 0-2 t1', 'W 2-0 t2 winners 3', 'W 2-1 t1 finals 1'];
    expect(lineOf(two, { seeds })).toEqual({
      kind: 'story',
      text: 'Swept by Team t2 and Team t1. Beat both for the title.',
    });
    expect(lineOf(UNBEATEN, { seeds })).toEqual({
      kind: 'story',
      text: 'Seeded third. Two sweeps, then a 2–1 final.',
    });
  });

  it('tells no answer to a team that it may not name', () => {
    const two = ['L 0-2 t2', 'L 0-2 t1', 'W 2-0 t2 winners 3', 'W 2-1 t1 finals 1'];
    const line = lineOf(two, { droppedOut: ['t2'] });
    expect(JSON.stringify(line)).not.toMatch(/Team t2|both/u);
  });

  it('names the beaten finalist of an ordinary title', () => {
    expect(lineOf(UNBEATEN, { earlier: 1 })).toEqual({
      kind: 'story',
      text: 'Beat Team t1 for title No. 2.',
    });
  });

  it('has no story where the final is not stored', () => {
    expect(lineOf(['W 2-0 t2'])).toEqual({ kind: 'plain' });
    expect(lineOf(['W 2-0 t2'], { season: { isOver: false } })).toEqual({ kind: 'plain' });
  });

  it('doubts a title whose last final was corrected to a loss', () => {
    const corrected = [...RESET.slice(0, -1), 'L 1-2 t1 finals 2'];
    expect(lineOf(corrected)).toEqual({ kind: 'doubt' });
    // The stored totals are as old as the title.
    expect(lineOf(corrected, { season: { matchWins: 4, matchLosses: 1 } })).toEqual({
      kind: 'doubt',
    });
  });
});
