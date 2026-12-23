import { describe, expect, it } from 'vitest';

import { getLeagueTimeUtc } from '@/utils/timezone';

import { NEXT_SEASON_START, upcomingSeasonStart } from '../nextSeason';

describe('upcomingSeasonStart', () => {
  it.each([
    ['the day before', getLeagueTimeUtc(2027, 1, 6, 12, 0), NEXT_SEASON_START],
    ['the day itself', getLeagueTimeUtc(2027, 1, 7, 9, 0), NEXT_SEASON_START],
    // Friday already in UTC, still the league's Thursday.
    ['the evening of that day', getLeagueTimeUtc(2027, 1, 7, 23, 30), NEXT_SEASON_START],
    ['the day after', getLeagueTimeUtc(2027, 1, 8, 0, 30), null],
  ])('on %s', (_name, now, expected) => {
    expect(upcomingSeasonStart(now)).toBe(expected);
  });
});
