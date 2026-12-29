import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Match } from '@/types';

import { leagueNightKey } from '../leagueNight';
import { isMatchCompleted, isMatchOpenForScoring } from '../matchStatus';
import {
  holdFinishedNight,
  isMatchOverdue,
  nextMyMatchCardBoundary,
  nextOverdueBoundary,
  OVERDUE_AFTER_HOURS,
  pickMyMatchCard,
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

  // Fri noon: the 7:30 match is 16h30m old at 11:30 AM. It said "Up next" for as
  // long as the 9:00 match kept the night on the card.
  it.each([
    [et(18, 11, 29), ['m-630', 'm-730', 'm-900'], []],
    [et(18, 11, 30), ['m-630', 'm-900'], ['m-730']],
    [et(18, 11, 31), ['m-630', 'm-900'], ['m-730']],
    [et(18, 12, 59), ['m-630', 'm-900'], ['m-730']],
    // Nothing is left to play: the night falls back to what was played.
    [et(18, 13), ['m-630'], ['m-730', 'm-900']],
  ])('at %s moves each match to the owed list on its own time', (now, night, overdue) => {
    const result = pickMyMatchNight(
      [
        makeMatch('m-630', et(17, 18, 30), true),
        makeMatch('m-730', et(17, 19, 30)),
        makeMatch('m-900', et(17, 21)),
      ],
      now
    );

    expect(ids(result.night)).toEqual(night);
    expect(ids(result.overdue)).toEqual(overdue);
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

/**
 * The results window (holdFinishedNight). Thursday 17 December 2026 (EST): two
 * final matches at 7:00 and 8:30 PM, and next Thursday already posted. The
 * window ends at the last start + 16 h: 12:30 PM Friday.
 */
describe('pickMyMatchCard: a finished night stays for its results window', () => {
  const tonightFinal = () => [
    makeMatch('m-700', et(17, 19), true),
    makeMatch('m-830', et(17, 20, 30), true),
  ];
  const nextWeek = () => [
    makeMatch('m-next-700', et(24, 19)),
    makeMatch('m-next-830', et(24, 20, 30)),
  ];
  const lastStartPlus16h = (minutes: number) =>
    new Date(et(17, 20, 30).getTime() + (OVERDUE_AFTER_HOURS * 60 + minutes) * 60 * 1000);

  it('keeps tonight at 10 PM Thursday, with next week as the Next line', () => {
    const card = pickMyMatchCard([...nextWeek(), ...tonightFinal()], et(17, 22));

    expect(ids(card.night)).toEqual(['m-700', 'm-830']);
    expect(card.isFinished).toBe(true);
    expect(card.isPrevious).toBe(false);
    expect(ids(card.next)).toEqual(['m-next-700', 'm-next-830']);
    expect(card.overdue).toEqual([]);
  });

  it('still holds it the following morning (Fri 9 AM)', () => {
    const card = pickMyMatchCard([...tonightFinal(), ...nextWeek()], et(18, 9));

    expect(ids(card.night)).toEqual(['m-700', 'm-830']);
    expect(ids(card.next)).toEqual(['m-next-700', 'm-next-830']);
  });

  it('moves on to the next night one minute after the last start + 16 h, not before', () => {
    const matches = [...tonightFinal(), ...nextWeek()];

    const justBefore = pickMyMatchCard(matches, lastStartPlus16h(-1));
    expect(justBefore.isFinished).toBe(true);
    expect(ids(justBefore.night)).toEqual(['m-700', 'm-830']);

    const atEnd = pickMyMatchCard(matches, lastStartPlus16h(0));
    expect(atEnd.isFinished).toBe(false);
    expect(ids(atEnd.night)).toEqual(['m-next-700', 'm-next-830']);

    const after = pickMyMatchCard(matches, lastStartPlus16h(1));
    expect(after.isFinished).toBe(false);
    expect(after.next).toEqual([]);
    expect(ids(after.night)).toEqual(['m-next-700', 'm-next-830']);
    // The same as the card before this step existed.
    expect(after).toEqual({
      ...pickMyMatchNight(matches, lastStartPlus16h(1)),
      isFinished: false,
      next: [],
    });
  });

  it('ends the window at 12:30 PM EST in December', () => {
    expect(lastStartPlus16h(0).toISOString()).toBe('2026-12-18T17:30:00.000Z');
  });

  it('ends the window at 12:30 PM EDT in July', () => {
    // Thu 16 July 2026 is EDT (UTC-4).
    const july = [
      makeMatch('m-jul-700', et(16, 19, 0, 7), true),
      makeMatch('m-jul-830', et(16, 20, 30, 7), true),
    ];
    const posted = [makeMatch('m-jul-next', et(23, 19, 0, 7))];
    const matches = [...july, ...posted];

    expect(pickMyMatchCard(matches, et(17, 12, 29, 7)).isFinished).toBe(true);
    const atEnd = pickMyMatchCard(matches, et(17, 12, 30, 7));
    expect(atEnd.isFinished).toBe(false);
    expect(ids(atEnd.night)).toEqual(['m-jul-next']);
    expect(et(17, 12, 30, 7).toISOString()).toBe('2026-07-17T16:30:00.000Z');
  });

  it('holds a night of one match', () => {
    const card = pickMyMatchCard(
      [makeMatch('m-only', et(17, 19), true), makeMatch('m-next', et(24, 19))],
      et(17, 21)
    );

    expect(ids(card.night)).toEqual(['m-only']);
    expect(ids(card.next)).toEqual(['m-next']);
  });

  it('holds a night of more than two matches, all of them', () => {
    const card = pickMyMatchCard(
      [
        makeMatch('m-3', et(17, 21), true),
        makeMatch('m-1', et(17, 18, 30), true),
        makeMatch('m-2', et(17, 19, 45), true),
        makeMatch('m-next', et(24, 19)),
      ],
      et(17, 23)
    );

    expect(ids(card.night)).toEqual(['m-1', 'm-2', 'm-3']);
  });

  it('holds a night that ended in a tie (completed, no winner)', () => {
    const tie = makeMatch('m-tie', et(17, 19), true);
    const card = pickMyMatchCard([tie, makeMatch('m-next', et(24, 19))], et(17, 22));

    expect(ids(card.night)).toEqual(['m-tie']);
    expect(card.isFinished).toBe(true);
  });

  it('does not hold a night with a match still to score: that night stays as it is', () => {
    const matches = [
      makeMatch('m-700', et(17, 19), true),
      makeMatch('m-830', et(17, 20, 30)),
      ...nextWeek(),
    ];

    const card = pickMyMatchCard(matches, et(17, 22));
    expect(card.isFinished).toBe(false);
    expect(ids(card.night)).toEqual(['m-700', 'm-830']);
    expect(card.next).toEqual([]);
  });

  it('never makes a match final or scorable because time passed', () => {
    const matches = [
      makeMatch('m-700', et(17, 19), true),
      makeMatch('m-830', et(17, 20, 30)),
      ...nextWeek(),
    ];
    const before = matches.map((match) => [
      match.id,
      isMatchCompleted(match),
      isMatchOpenForScoring(match),
    ]);

    for (const now of [et(17, 22), et(18, 9), lastStartPlus16h(1), et(24, 23)]) {
      const card = pickMyMatchCard(matches, now);
      // The unscored 8:30 match is never on the card as a final row, and the
      // finished night is never held while it is open.
      expect(card.isFinished).toBe(false);
      for (const match of [...card.night, ...card.next, ...card.overdue]) {
        expect(isMatchCompleted(match)).toBe(match.id === 'm-700');
      }
    }
    // Overdue at 12:30 PM Friday: a Score owed line, still open, never final.
    const owed = pickMyMatchCard(matches, lastStartPlus16h(1));
    expect(ids(owed.overdue)).toEqual(['m-830']);
    expect(
      matches.map((match) => [match.id, isMatchCompleted(match), isMatchOpenForScoring(match)])
    ).toEqual(before);
  });

  it('never holds a finished night over tonight', () => {
    // Thursday was final; Friday (today) has a match of its own.
    const card = pickMyMatchCard(
      [makeMatch('m-thu', et(17, 21), true), makeMatch('m-fri', et(18, 19))],
      et(18, 10)
    );

    expect(card.isFinished).toBe(false);
    expect(ids(card.night)).toEqual(['m-fri']);
  });

  it('prints the record on the last-played fallback when no next night is posted', () => {
    const card = pickMyMatchCard(tonightFinal(), et(17, 22));

    expect(card.isFinished).toBe(true);
    expect(card.isPrevious).toBe(true);
    expect(ids(card.night)).toEqual(['m-700', 'm-830']);
    expect(card.next).toEqual([]);

    const later = pickMyMatchCard(tonightFinal(), lastStartPlus16h(1));
    expect(later.isFinished).toBe(false);
    expect(later.isPrevious).toBe(true);
  });

  it('keeps an older owed score as a Score owed line while the night is held', () => {
    const card = pickMyMatchCard(
      [makeMatch('m-owed', et(10, 19)), ...tonightFinal(), ...nextWeek()],
      et(17, 22)
    );

    expect(ids(card.night)).toEqual(['m-700', 'm-830']);
    expect(ids(card.overdue)).toEqual(['m-owed']);
  });

  it('holds over matches with no date yet', () => {
    const card = pickMyMatchCard([...tonightFinal(), makeMatch('m-tbd', null)], et(17, 22));

    expect(ids(card.night)).toEqual(['m-700', 'm-830']);
    expect(ids(card.next)).toEqual(['m-tbd']);
  });

  it('holds a night whose matches share one start time, until that time + 16 h', () => {
    // An old season stored only the night, so both matches read 7:00 PM.
    const matches = [
      makeMatch('m-a', et(17, 19), true),
      makeMatch('m-b', et(17, 19), true),
      makeMatch('m-next', et(24, 19)),
    ];

    const held = pickMyMatchCard(matches, et(18, 10, 59));
    expect(held.isFinished).toBe(true);
    expect(ids(held.night)).toEqual(['m-a', 'm-b']);

    expect(pickMyMatchCard(matches, et(18, 11)).isFinished).toBe(false);
  });

  it('holds the night past a postponed match on it, which never shows', () => {
    const card = pickMyMatchCard(
      [...tonightFinal(), makeMatch('m-ppd', et(17, 21), false, 'postponed'), ...nextWeek()],
      et(17, 22)
    );

    expect(card.isFinished).toBe(true);
    expect(ids(card.night)).toEqual(['m-700', 'm-830']);
  });

  it('does not hold a finished night in front of an earlier night still to score', () => {
    // A Wednesday 11 PM makeup is not owed until 3 PM Thursday; a Thursday
    // morning makeup is already final.
    const matches = [makeMatch('m-wed', et(16, 23)), makeMatch('m-thu', et(17, 10), true)];

    const card = pickMyMatchCard(matches, et(17, 14));

    expect(card.isFinished).toBe(false);
    expect(ids(card.night)).toEqual(['m-wed']);
    expect(card.next).toEqual([]);
  });

  it('prints no record when the last result is for another night than the finished one', () => {
    // A forfeit entered ahead of next week's night: the last result on file.
    const forfeit = makeMatch('m-forfeit', et(24, 19), true);

    const card = pickMyMatchCard([...tonightFinal(), forfeit], et(17, 22));

    expect(card.isPrevious).toBe(true);
    expect(ids(card.night)).toEqual(['m-forfeit']);
    expect(card.isFinished).toBe(false);
  });

  it('leaves a pick with no night as it is', () => {
    const empty = { night: [], isPrevious: false, overdue: [] };

    expect(holdFinishedNight(empty, tonightFinal(), et(17, 22))).toEqual({
      ...empty,
      isFinished: false,
      next: [],
    });
  });

  it('is a separate step: the pick before it is unchanged', () => {
    const matches = [...tonightFinal(), ...nextWeek()];
    const pick = pickMyMatchNight(matches, et(17, 22));

    expect(ids(pick.night)).toEqual(['m-next-700', 'm-next-830']);
    expect(holdFinishedNight(pick, matches, et(17, 22)).next).toBe(pick.night);
  });
});

describe('nextMyMatchCardBoundary', () => {
  it('wakes the card at the end of the results window', () => {
    const matches = [
      makeMatch('m-700', et(17, 19), true),
      makeMatch('m-830', et(17, 20, 30), true),
      makeMatch('m-next', et(24, 19)),
    ];

    expect(nextMyMatchCardBoundary(matches, et(17, 22))).toEqual(et(18, 12, 30));
  });

  it('wakes at an overdue boundary when that comes first', () => {
    const matches = [makeMatch('m-700', et(17, 19)), makeMatch('m-830', et(17, 20, 30))];

    expect(nextMyMatchCardBoundary(matches, et(17, 18))).toEqual(
      nextOverdueBoundary(matches, et(17, 18))
    );
  });

  it('returns null when nothing changes by the clock', () => {
    expect(nextMyMatchCardBoundary([makeMatch('m-old', et(3, 19), true)], et(17, 12))).toBeNull();
  });
});
