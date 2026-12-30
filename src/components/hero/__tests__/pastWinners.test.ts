import { describe, expect, it } from 'vitest';

import { resultHeadline, type WeekWinners } from '../pastWinners';

const week = (number: number, ...winners: Array<[number, string]>): WeekWinners => ({
  week: number,
  winners: winners.map(([place, names]) => ({ place, names })),
});

describe('resultHeadline', () => {
  it('names the winners of the newest week, whatever the saved order', () => {
    const saved = [week(3, [2, 'Jo & Pat'], [1, ' Max & Sam ']), week(1, [1, 'Ann & Bo'])];
    expect(resultHeadline(saved)).toBe('Max & Sam take Week 3.');
    expect(resultHeadline([...saved].reverse())).toBe('Max & Sam take Week 3.');
  });

  it.each([
    ['Max and Sam', 'Max and Sam take Week 2.'],
    ['Max/Sam', 'Max/Sam take Week 2.'],
    ['Sandy', 'Week 2 goes to Sandy.'],
  ])('fits its verb to "%s"', (names, headline) => {
    expect(resultHeadline([week(2, [1, names])])).toBe(headline);
  });

  it.each<[string, WeekWinners[]]>([
    ['nothing is saved', []],
    ['the newest week has no names yet', [week(2, [1, 'Ann & Bo']), week(3, [1, '  '])]],
    ['nobody is first', [week(3, [2, 'Jo & Pat'])]],
    ['two pairs share first place', [week(3, [1, 'Max & Sam'], [1, 'Jo & Pat'])]],
    ['one of two first places has no name', [week(3, [1, 'Max & Sam'], [1, ' '])]],
    ['the week field was emptied, which saves 0', [week(0, [1, 'Max & Sam'])]],
    ['the week has no number', [{ winners: [{ place: 1, names: 'A & B' }] } as WeekWinners]],
  ])('says nothing when %s', (_why, saved) => {
    expect(resultHeadline(saved)).toBeNull();
  });
});
