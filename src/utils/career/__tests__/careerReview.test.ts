import { describe, expect, it } from 'vitest';

import type { CareerRanking, CareerReview } from '@/types/career';

import { countText, hasCertainPlace, isInReview, placeRows } from '../careerReview';

const row = (teamId: string, careerPowerScore: number, inReview?: CareerReview) =>
  ({ teamId, careerPowerScore, championships: 0, ...(inReview && { inReview }) }) as CareerRanking;
const score = (low: number, high: number): CareerReview => ({ careerPowerScore: { low, high } });
const places = (rows: CareerRanking[], direction: 'asc' | 'desc' = 'desc') =>
  placeRows(rows, 'careerPowerScore', direction).map(
    ({ ranking, place }) => `${place ?? '–'} ${ranking.teamId}`
  );

describe('the numbers of a career list', () => {
  it('are 1, 2, 3 while nothing is under review', () => {
    expect(places([row('b', 70), row('a', 80), row('c', 60)])).toEqual(['1 a', '2 b', '3 c']);
    expect(places([row('b', 70), row('a', 80), row('c', 60)], 'asc')).toEqual([
      '1 c',
      '2 b',
      '3 a',
    ]);
  });

  it('put a team under review last without a number, and move nobody up into its place', () => {
    const rows = [row('held', 80, score(74, 80)), row('a', 90), row('b', 76), row('c', 60)];
    expect(places(rows)).toEqual(['1 a', '– b', '4 c', '– held']);
  });

  it('count the other way round too', () => {
    const rows = [row('held', 80, score(74, 80)), row('a', 90), row('b', 76), row('c', 60)];
    expect(places(rows, 'asc')).toEqual(['1 c', '– b', '4 a', '– held']);
  });

  it('keep a title count in the list, without a number for the teams it can pass', () => {
    const titles = (teamId: string, championships: number, inReview?: CareerReview) =>
      ({ teamId, championships, ...(inReview && { inReview }) }) as CareerRanking;
    const rows = [
      titles('two', 2),
      titles('one', 1),
      titles('held', 0, { championships: { low: 0, high: 1 } }),
    ];
    expect(
      placeRows(rows, 'championships', 'desc').map(({ ranking, place }) => [ranking.teamId, place])
    ).toEqual([
      ['two', 1],
      ['one', null],
      ['held', null],
    ]);
  });
});

it('a place is certain only when no other team can be on either side of it', () => {
  const held = row('held', 80, score(74, 80));
  const all = [held, row('a', 90), row('level', 80), row('b', 76), row('c', 60)];
  const certain = all.filter((team) => hasCertainPlace(team, all, 'careerPowerScore'));
  expect(certain.map((team) => team.teamId)).toEqual(['a', 'c']);
  expect(isInReview(held, 'careerPowerScore')).toBe(true);
  expect(isInReview(held, 'careerMatchWins')).toBe(false);
  expect(isInReview(undefined, 'careerMatchWins')).toBe(false);
});

it('counts titles that can be one more, and never a zero that nobody knows', () => {
  const open = (low: number, high: number) => ({ inReview: { championships: { low, high } } });
  expect(countText(open(7, 8), 'championships', 7)).toBe('7 or 8');
  expect(countText(open(6, 8), 'championships', 6)).toBe('6 to 8');
  expect(countText(open(0, 1), 'championships', 0)).toBe('Under review');
  expect(countText(open(0, 1), 'runnerUps', 2)).toBe('2');
  expect(countText(null, 'championships', 0)).toBe('0');
});
