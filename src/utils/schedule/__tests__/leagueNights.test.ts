import { describe, expect, it } from 'vitest';

import type { Match } from '@/types';
import { leagueDayDate } from '@/utils/leagueNight';

import { countNight, leagueNightLabel, nightsBeside, shortNight } from '../leagueNights';

const NIGHTS = ['2026-12-03', '2026-12-10', '2026-12-17', '2027-01-07', '2027-01-14'];

describe('leagueNightLabel', () => {
  it.each([
    ['2026-12-17', 'Tonight'],
    ['2027-01-07', 'Next league night'],
    ['2027-01-14', 'League night'],
    ['2026-12-10', 'Last league night'],
    ['2026-12-03', 'League night'],
    ['2026-12-24', 'No league night'],
    ['2026-12-15', 'No league night'],
  ])('on a league night, says %s is "%s"', (night, label) => {
    expect(leagueNightLabel(night, NIGHTS, '2026-12-17')).toBe(label);
  });

  it('on any other day, tonight is not a league night', () => {
    expect(leagueNightLabel('2026-12-15', NIGHTS, '2026-12-15')).toBe('Today');
    expect(leagueNightLabel('2026-12-17', NIGHTS, '2026-12-15')).toBe('Next league night');
    expect(leagueNightLabel('2026-12-17', NIGHTS, '2026-12-18')).toBe('Last league night');
  });

  it('is still right with no nights at all', () => {
    expect(leagueNightLabel('2026-12-17', [], '2026-12-17')).toBe('Today');
    expect(leagueNightLabel('2026-12-24', [], '2026-12-17')).toBe('No league night');
  });
});

describe('nightsBeside', () => {
  it('gives the known nights either side, also from a day that is not one', () => {
    expect(nightsBeside('2026-12-10', NIGHTS)).toEqual({
      previous: '2026-12-03',
      next: '2026-12-17',
    });
    expect(nightsBeside('2026-12-24', NIGHTS)).toEqual({
      previous: '2026-12-17',
      next: '2027-01-07',
    });
  });

  it('gives nothing past either end', () => {
    expect(nightsBeside('2026-12-03', NIGHTS).previous).toBeUndefined();
    expect(nightsBeside('2027-01-14', NIGHTS).next).toBeUndefined();
  });

  it('never goes back past the start of the season, but can come forward into it', () => {
    expect(nightsBeside('2026-12-10', NIGHTS, '2026-12-05').previous).toBeUndefined();
    expect(nightsBeside('2026-11-05', NIGHTS, '2026-12-05')).toEqual({
      previous: undefined,
      next: '2026-12-10',
    });
  });
});

describe('shortNight', () => {
  it('prints the day without its year', () => {
    expect(shortNight(leagueDayDate('2026-12-17'))).toBe('THU 12.17');
  });
});

describe('countNight', () => {
  const match = (date: string, overrides: Partial<Match> = {}) =>
    ({ id: date, date, iscompleted: false, ...overrides }) as Match;

  it('counts one league night, in league time, by what each tab holds', () => {
    const matches = [
      match('2026-12-17T23:30:00.000Z', { iscompleted: true }),
      // 9 PM on the same Thursday is Friday in UTC.
      match('2026-12-18T02:00:00.000Z'),
      match('2026-12-17T23:30:00.000Z', { status: 'postponed' }),
      match('2026-12-17T23:30:00.000Z', { iscompleted: null }),
      match('2026-12-24T23:30:00.000Z'),
      match('not-a-date'),
    ];

    expect(countNight(matches, '2026-12-17')).toEqual({ completed: 1, upcoming: 3, open: 2 });
  });

  it('counts nothing before the matches load', () => {
    expect(countNight(undefined, '2026-12-17')).toEqual({ completed: 0, upcoming: 0, open: 0 });
  });
});
