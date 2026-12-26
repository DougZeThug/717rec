import { describe, expect, it } from 'vitest';

import type { BracketGroupRow, ViewerMatch } from '@/services/brackets/viewer/types';

import { isFinishedWithUnplayedMatches } from '../bracketCompleteness';

const WINNERS = 10;
const LOSERS = 11;
const FINAL = 12;
const groups: BracketGroupRow[] = [
  { id: WINNERS, number: 1 },
  { id: LOSERS, number: 2 },
  { id: FINAL, number: 3 },
];

type Side = ViewerMatch['opponent1'];

const match = (group_id: number, opponent1: Side, opponent2: Side): ViewerMatch => ({
  id: 1,
  stage_id: 1,
  group_id,
  round_id: 1,
  number: 1,
  status: 'ready',
  opponent1,
  opponent2,
});

const played = match(WINNERS, { id: 1, result: 'win' }, { id: 2, result: 'loss' });
const waiting = (group: number) => match(group, { id: 1 }, { id: 2 });

describe('isFinishedWithUnplayedMatches', () => {
  it.each([
    ['winners', WINNERS],
    ['losers', LOSERS],
  ])('finds two teams with no result in the %s bracket of a finished bracket', (_name, group) => {
    expect(isFinishedWithUnplayedMatches('completed', [played, waiting(group)], groups)).toBe(true);
  });

  it('does not count an unplayed grand final reset', () => {
    expect(isFinishedWithUnplayedMatches('completed', [played, waiting(FINAL)], groups)).toBe(
      false
    );
  });

  it.each(['pending', 'in_progress', null, undefined])(
    'says nothing about a bracket that is %s',
    (state) => {
      expect(isFinishedWithUnplayedMatches(state, [waiting(WINNERS)], groups)).toBe(false);
    }
  );

  it.each<[string, Side, Side]>([
    ['a bye', { id: 1 }, { id: null, result: 'bye' }],
    ['an empty slot', { id: 1 }, { id: null }],
    ['a missing side', { id: 1 }, null],
    ['two empty slots', { id: null }, { id: null }],
    ['a result on the first side only', { id: 1, result: 'win' }, { id: 2 }],
    ['a result on the second side only', { id: 1 }, { id: 2, result: 'loss' }],
  ])('accepts %s', (_name, opponent1, opponent2) => {
    const matches = [match(LOSERS, opponent1, opponent2)];
    expect(isFinishedWithUnplayedMatches('completed', matches, groups)).toBe(false);
  });

  it('counts a score without a result as unplayed', () => {
    const matches = [match(WINNERS, { id: 1, score: 1 }, { id: 2, score: 0 })];
    expect(isFinishedWithUnplayedMatches('completed', matches, groups)).toBe(true);
  });

  it('keeps the drawing when the groups are not known', () => {
    expect(isFinishedWithUnplayedMatches('completed', [waiting(WINNERS)], undefined)).toBe(false);
    expect(isFinishedWithUnplayedMatches('completed', [waiting(99)], groups)).toBe(false);
  });
});
