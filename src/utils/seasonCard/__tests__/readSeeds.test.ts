import { describe, expect, it } from 'vitest';

import { readSeeds } from '../readSeeds';

const rows = (...entries: Array<[string | null, number | null]>) =>
  entries.map(([teamId, position]) => ({ teamId, position }));

describe('readSeeds', () => {
  it('reads the seeds in any order, and leaves out a row with no place', () => {
    expect(readSeeds(rows(['b', 2], ['a', 1], ['c', 3], ['d', null]))).toEqual({
      a: 1,
      b: 2,
      c: 3,
    });
  });

  it.each([
    ['a place is stored twice', rows(['a', 1], ['b', 1])],
    ['a place is missing', rows(['a', 1], ['b', 3])],
    ['a place has no team', rows(['a', 1], [null, 2])],
    ['a team is in it twice', rows(['a', 1], ['a', 2])],
    ['nothing is stored', []],
  ])('gives no seed when %s', (_why, list) => {
    expect(readSeeds(list)).toEqual({});
  });
});
