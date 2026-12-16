import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Match } from '@/types';

import { leagueNightKey } from '../leagueNight';
import {
  isMatchOverdue,
  nextOverdueBoundary,
  OVERDUE_AFTER_HOURS,
  pickMyMatchNight,
} from '../myMatchNight';
import { getLeagueTimeUtc } from '../timezone';

/**
 * An instant named by the wall clock in league time (America/New_York), so
 * every case means the same night in every runner timezone. December is EST.
 * Thursday 17 December 2026 is "tonight"; 10 December is last week.
 */
const et = (day: number, hour: number, minute = 0, month = 12) =>
  getLeagueTimeUtc(2026, month, day, hour, minute);

const makeMatch = (
  id: string,
  date: Date | null,
  iscompleted: boolean | null = false,
  status: Match['status'] = null
) =>
  ({
    id,
    team1Id: 'team-1',
    team2Id: 'team-2',
    date: date ? date.toISOString() : undefined,
    iscompleted,
    status,
  }) as Match;

const ids = (matches: Match[]) => matches.map((match) => match.id);

describe('pickMyMatchNight', () => {
  it('shows both open matches tonight, in order, with nothing owed', () => {
    const result = pickMyMatchNight(
      [makeMatch('m-830', et(17, 20, 30)), makeMatch('m-700', et(17, 19))],
      et(17, 18)
    );

    expect(ids(result.night)).toEqual(['m-700', 'm-830']);
    expect(result.isPrevious).toBe(false);
    expect(result.overdue).toEqual([]);
  });

  it('keeps a final match next to the open one on the same night', () => {
    // 8:05 PM: the 6:30 game is scored, the 8:30 game is still to play.
    const result = pickMyMatchNight(
      [makeMatch('m-630', et(17, 18, 30), true), makeMatch('m-830', et(17, 20, 30))],
      et(17, 20, 5)
    );

    expect(ids(result.night)).toEqual(['m-630', 'm-830']);
    expect(result.isPrevious).toBe(false);
  });

  it("shows tonight, not last week's unscored match, and lists that one as owed", () => {
    const result = pickMyMatchNight(
      [
        makeMatch('m-last-week', et(10, 19)),
        makeMatch('m-tonight-7', et(17, 19)),
        makeMatch('m-tonight-830', et(17, 20, 30)),
      ],
      et(17, 17)
    );

    expect(ids(result.night)).toEqual(['m-tonight-7', 'm-tonight-830']);
    expect(result.isPrevious).toBe(false);
    expect(ids(result.overdue)).toEqual(['m-last-week']);
  });

  it('falls back to the last played night and still lists the owed score', () => {
    const result = pickMyMatchNight(
      [
        makeMatch('m-played', et(3, 19), true),
        makeMatch('m-owed', et(10, 19)),
        makeMatch('m-played-2', et(3, 20, 30), true),
      ],
      et(15, 12)
    );

    expect(ids(result.night)).toEqual(['m-played', 'm-played-2']);
    expect(result.isPrevious).toBe(true);
    expect(ids(result.overdue)).toEqual(['m-owed']);
  });

  it('still shows a 9 PM match at 12:30 AM Friday', () => {
    const result = pickMyMatchNight([makeMatch('m-9pm', et(17, 21))], et(18, 0, 30));

    expect(ids(result.night)).toEqual(['m-9pm']);
    expect(result.isPrevious).toBe(false);
    expect(result.overdue).toEqual([]);
  });

  it('turns a match overdue at exactly 16 hours, not before', () => {
    const start = et(17, 19);
    const match = makeMatch('m-7pm', start);
    const hours = (h: number, m = 0) => new Date(start.getTime() + (h * 60 + m) * 60 * 1000);

    expect(OVERDUE_AFTER_HOURS).toBe(16);
    expect(isMatchOverdue(match, hours(15, 59))).toBe(false);
    expect(isMatchOverdue(match, hours(16))).toBe(true);

    expect(ids(pickMyMatchNight([match], hours(15, 59)).night)).toEqual(['m-7pm']);
    const owed = pickMyMatchNight([match], hours(16));
    expect(owed.night).toEqual([]);
    expect(ids(owed.overdue)).toEqual(['m-7pm']);
  });

  it('keeps the whole night when only its early match is overdue', () => {
    // Fri 12:45 PM: the 7:30 match is 17h15m old, the 9:00 match 15h45m.
    const result = pickMyMatchNight(
      [makeMatch('m-730', et(17, 19, 30)), makeMatch('m-900', et(17, 21))],
      et(18, 12, 45)
    );

    expect(isMatchOverdue(result.night[0], et(18, 12, 45))).toBe(true);
    expect(ids(result.night)).toEqual(['m-730', 'm-900']);
    // Already on the card, so not repeated in the owed line.
    expect(result.overdue).toEqual([]);
  });

  it('treats a match with no result recorded (null) as open, and overdue after 16 hours', () => {
    const match = makeMatch('m-null', et(17, 19), null);

    expect(ids(pickMyMatchNight([match], et(17, 18)).night)).toEqual(['m-null']);
    expect(isMatchOverdue(match, et(18, 11))).toBe(true);
    expect(ids(pickMyMatchNight([match], et(18, 11)).overdue)).toEqual(['m-null']);
  });

  it('never calls a match with no date overdue, and shows it when no night is set', () => {
    const undated = makeMatch('m-tbd', null);

    expect(isMatchOverdue(undated, et(31, 12))).toBe(false);
    const result = pickMyMatchNight([undated, makeMatch('m-played', et(10, 19), true)], et(15, 12));
    expect(ids(result.night)).toEqual(['m-tbd']);
    expect(result.isPrevious).toBe(false);
    expect(result.overdue).toEqual([]);
  });

  it('prefers a dated night over a match with no date', () => {
    const result = pickMyMatchNight(
      [makeMatch('m-tbd', null), makeMatch('m-tonight', et(17, 19))],
      et(17, 12)
    );

    expect(ids(result.night)).toEqual(['m-tonight']);
  });

  it('falls back to the most recent night when every match is final', () => {
    const result = pickMyMatchNight(
      [
        makeMatch('m-old', et(3, 19), true),
        makeMatch('m-recent-7', et(10, 19), true),
        makeMatch('m-recent-830', et(10, 20, 30), true),
      ],
      et(15, 12)
    );

    expect(ids(result.night)).toEqual(['m-recent-7', 'm-recent-830']);
    expect(result.isPrevious).toBe(true);
    expect(result.overdue).toEqual([]);
  });

  it('returns nothing for a team with no matches', () => {
    expect(pickMyMatchNight([], et(17, 12))).toEqual({
      night: [],
      isPrevious: false,
      overdue: [],
    });
  });

  it('shows all four matches of a four-match night', () => {
    const result = pickMyMatchNight(
      [
        makeMatch('m-4', et(17, 21)),
        makeMatch('m-1', et(17, 18, 30), true),
        makeMatch('m-3', et(17, 20)),
        makeMatch('m-2', et(17, 19, 15), true),
      ],
      et(17, 20, 10)
    );

    expect(ids(result.night)).toEqual(['m-1', 'm-2', 'm-3', 'm-4']);
  });

  it('leaves postponed and canceled matches off the card and out of the owed line', () => {
    const result = pickMyMatchNight(
      [
        makeMatch('m-postponed', et(10, 19), false, 'postponed'),
        makeMatch('m-canceled', et(17, 18, 30), false, 'canceled'),
        makeMatch('m-tonight', et(17, 19)),
      ],
      et(17, 12)
    );

    expect(ids(result.night)).toEqual(['m-tonight']);
    expect(result.overdue).toEqual([]);
  });

  it('keeps the league night and the 16-hour rule across the end of daylight saving', () => {
    // Thu 29 Oct 2026 is EDT (UTC-4); clocks go back on Sun 1 Nov.
    const lateOct = makeMatch('m-oct-9pm', et(29, 21, 0, 10));
    expect(lateOct.date).toBe('2026-10-30T01:00:00.000Z');
    expect(leagueNightKey(lateOct.date)).toBe('2026-10-29');

    // Owed a score at 1 PM EDT Friday, not at 12:59.
    expect(isMatchOverdue(lateOct, et(30, 12, 59, 10))).toBe(false);
    expect(isMatchOverdue(lateOct, et(30, 13, 0, 10))).toBe(true);

    // Thu 5 Nov 2026 is EST (UTC-5): 7 PM and 9 PM are one night.
    const result = pickMyMatchNight(
      [makeMatch('m-nov-9pm', et(5, 21, 0, 11)), makeMatch('m-nov-7pm', et(5, 19, 0, 11))],
      et(5, 12, 0, 11)
    );
    expect(ids(result.night)).toEqual(['m-nov-7pm', 'm-nov-9pm']);
    expect(leagueNightKey(result.night[1].date)).toBe('2026-11-05');
  });

  describe('in a UTC browser', () => {
    const originalTz = process.env.TZ;

    beforeAll(() => {
      process.env.TZ = 'UTC';
    });

    afterAll(() => {
      process.env.TZ = originalTz;
    });

    it('groups a 7 PM and a 10 PM Eastern match as one league night', () => {
      // 10 PM EST is 03:00 UTC the next day: a UTC calendar would split them.
      const result = pickMyMatchNight(
        [makeMatch('m-7pm', et(17, 19)), makeMatch('m-10pm', et(17, 22))],
        et(17, 12)
      );

      expect(ids(result.night)).toEqual(['m-7pm', 'm-10pm']);
    });
  });
});

describe('nextOverdueBoundary', () => {
  const plus16h = (date: Date) => new Date(date.getTime() + OVERDUE_AFTER_HOURS * 60 * 60 * 1000);

  it('returns null with no open matches', () => {
    expect(nextOverdueBoundary([], et(17, 12))).toBeNull();
    expect(nextOverdueBoundary([makeMatch('m-final', et(17, 19), true)], et(17, 12))).toBeNull();
  });

  it('picks the earliest boundary still to come', () => {
    const boundary = nextOverdueBoundary(
      [makeMatch('m-830', et(17, 20, 30)), makeMatch('m-700', et(17, 19))],
      et(17, 18)
    );

    expect(boundary).toEqual(plus16h(et(17, 19)));
  });

  it('skips matches already overdue, final, postponed or with no date', () => {
    const boundary = nextOverdueBoundary(
      [
        makeMatch('m-last-week', et(10, 19)),
        makeMatch('m-final', et(17, 18), true),
        makeMatch('m-postponed', et(17, 18, 30), false, 'postponed'),
        makeMatch('m-tbd', null),
        makeMatch('m-tonight', et(17, 20, 30)),
      ],
      et(17, 17)
    );

    expect(boundary).toEqual(plus16h(et(17, 20, 30)));
  });

  it('returns null at the exact moment the last match turns overdue', () => {
    const start = et(17, 19);
    expect(nextOverdueBoundary([makeMatch('m-7pm', start)], plus16h(start))).toBeNull();
  });
});
