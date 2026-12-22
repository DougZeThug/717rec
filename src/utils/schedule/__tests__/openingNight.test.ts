import { describe, expect, it } from 'vitest';

import type { Match } from '@/types';
import { getLeagueTimeUtc } from '@/utils/timezone';

import { nextNightToPlay, openingNight, upcomingThursdayKey } from '../openingNight';

// Thursday is league night. 9 AM in the league's zone on each day.
const THURSDAY = getLeagueTimeUtc(2026, 12, 17, 9, 0);
const FRIDAY = getLeagueTimeUtc(2026, 12, 18, 9, 0);

/** A match at 9 PM Eastern: already the next day in UTC. */
const match = (day: string, overrides: Partial<Match> = {}): Match => {
  const [year, month, date] = day.split('-').map(Number);
  return {
    id: day,
    team1Id: 'a',
    team2Id: 'b',
    date: getLeagueTimeUtc(year, month, date, 21, 0).toISOString(),
    iscompleted: false,
    ...overrides,
  };
};
const played = (day: string) => match(day, { iscompleted: true });
const canceled = (day: string) => match(day, { status: 'canceled' });

describe('openingNight', () => {
  it.each([
    ['has a match', [match('2026-12-17')], []],
    ['has matches that are all played', [played('2026-12-17')], []],
    ['has timeslots and no match yet', [played('2026-12-10')], ['2026-12-10', '2026-12-17']],
    ['has only called-off matches', [played('2026-12-10'), canceled('2026-12-17')], []],
  ])('is the upcoming Thursday when it %s', (_name, matches, slots) => {
    expect(openingNight(matches, slots, THURSDAY)).toBe('2026-12-17');
  });

  it.each([
    [
      'the next night to play',
      [played('2026-12-10'), match('2027-01-07'), match('2027-01-14')],
      ['2026-12-10'],
      '2027-01-07',
    ],
    ['else the newest posted night', [played('2026-12-03')], ['2026-12-10'], '2026-12-10'],
    ['else the last night played', [played('2026-12-03'), played('2026-12-10')], [], '2026-12-10'],
    ['never a called-off night', [played('2026-12-10'), canceled('2027-01-07')], [], '2026-12-10'],
    ['today when there is nothing at all', [], [], '2026-12-17'],
  ])('on an empty league night, is %s', (_name, matches, slots, night) => {
    expect(openingNight(matches, slots, THURSDAY)).toBe(night);
  });

  it.each([
    [
      'the last night played',
      [played('2026-12-10'), played('2026-12-17'), match('2027-01-07')],
      ['2026-12-17'],
      '2026-12-17',
    ],
    ['else the next night to play', [match('2027-01-07'), match('2027-01-14')], [], '2027-01-07'],
    ['else the newest posted night', [], ['2026-12-17', '2026-12-10'], '2026-12-17'],
    ['never a called-off night', [played('2026-12-10'), canceled('2026-12-17')], [], '2026-12-10'],
    ['the upcoming Thursday when there is nothing at all', [], [], '2026-12-24'],
  ])('the morning after, is %s', (_name, matches, slots, night) => {
    expect(openingNight(matches, slots, FRIDAY)).toBe(night);
  });

  it('cannot tell before the matches load', () => {
    expect(openingNight(undefined, ['2026-12-17'], THURSDAY)).toBeNull();
  });

  // Tonight's matches answer it on league night, so the page does not wait more.
  it('waits for the posted nights only when the matches do not answer it', () => {
    expect(openingNight([match('2026-12-17')], 'loading', THURSDAY)).toBe('2026-12-17');
    expect(openingNight([played('2026-12-10')], 'loading', THURSDAY)).toBeNull();
    expect(openingNight([played('2026-12-17')], 'loading', FRIDAY)).toBeNull();
  });

  // A read that failed is not a night with nothing on it.
  it('without the posted nights, uses the matches, but stays on today on a Thursday', () => {
    expect(openingNight([played('2026-12-17')], 'failed', FRIDAY)).toBe('2026-12-17');
    expect(openingNight([match('2026-12-17')], 'failed', THURSDAY)).toBe('2026-12-17');
    expect(openingNight([played('2026-12-10')], 'failed', THURSDAY)).toBeNull();
    expect(upcomingThursdayKey(THURSDAY)).toBe('2026-12-17');
  });

  it('leaves out a match with a date nobody can read', () => {
    expect(openingNight([match('2026-12-10', { date: 'not-a-date' })], [], FRIDAY)).toBe(
      '2026-12-24'
    );
  });

  // 9 PM Eastern on Thursday is Friday in UTC and in Tokyo.
  it('reads today in league time', () => {
    expect(upcomingThursdayKey(getLeagueTimeUtc(2026, 12, 17, 21, 0))).toBe('2026-12-17');
  });
});

// Timeslots are posted before the match-ups are set, so the next night often has
// no match row yet.
describe('nextNightToPlay', () => {
  it.each([
    [
      'a night with posted timeslots only',
      [played('2026-12-10')],
      ['2026-12-24', '2026-12-10'],
      '2026-12-24',
    ],
    ['tonight, with timeslots only', [], ['2026-12-24', '2026-12-17'], '2026-12-17'],
    ['tonight, with a match to play', [match('2026-12-17')], ['2026-12-17'], '2026-12-17'],
    [
      'a match night before a timeslots-only one',
      [match('2026-12-24')],
      ['2026-12-31'],
      '2026-12-24',
    ],
    [
      'a timeslots-only night before a match night',
      [match('2026-12-31')],
      ['2026-12-24'],
      '2026-12-24',
    ],
    [
      'next week when tonight is all played, although its timeslots are posted',
      [played('2026-12-17'), match('2026-12-24')],
      ['2026-12-17'],
      '2026-12-24',
    ],
    [
      'tonight while one match is called off and one is still to play',
      [canceled('2026-12-17'), match('2026-12-17')],
      ['2026-12-17'],
      '2026-12-17',
    ],
  ])('is %s', (_name, matches, slots, night) => {
    expect(nextNightToPlay(matches, slots, THURSDAY)).toBe(night);
  });

  it.each([
    ['tonight is all played and its timeslots are posted', [played('2026-12-17')], ['2026-12-17']],
    ['a posted night has only canceled matches', [canceled('2026-12-24')], ['2026-12-24']],
    [
      'a posted night has only postponed matches',
      [match('2026-12-24', { status: 'postponed' })],
      ['2026-12-24'],
    ],
    ['every night left without a score is in the past', [match('2026-12-10')], ['2026-12-03']],
    ['there is nothing at all', [], []],
    ['the matches have not loaded', undefined, ['2026-12-24']],
  ])('is none when %s', (_name, matches, slots) => {
    expect(nextNightToPlay(matches, slots, THURSDAY)).toBeNull();
  });
});
