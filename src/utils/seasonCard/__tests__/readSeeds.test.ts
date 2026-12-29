import { describe, expect, it } from 'vitest';

import { readSeeds } from '../readSeeds';

const rows = (...entries: Array<[string | null, number | null]>) =>
  entries.map(([teamId, position]) => ({ teamId, position }));

describe('readSeeds', () => {
  it('reads the seeds in any order, and leaves out an empty line', () => {
    expect(readSeeds(rows(['b', 2], ['a', 1], ['c', 3], [null, null]))).toEqual({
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
    ['a team has no place, so the list is one short', rows(['a', 1], ['b', 2], ['c', null])],
    ['nothing is stored', []],
  ])('gives no seed when %s', (_why, list) => {
    expect(readSeeds(list)).toEqual({});
  });
});
