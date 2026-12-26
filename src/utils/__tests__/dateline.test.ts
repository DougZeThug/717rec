import { describe, expect, it } from 'vitest';

import {
  formatDateline,
  formatDatelineDate,
  formatDatelineDay,
  formatDatelineMonth,
  formatDatelineStamp,
  formatDatelineTime,
  formatLastMeeting,
  formatLeagueDatelineStamp,
  formatLocalDatelineDay,
  formatLocalSpokenDay,
  formatLocalSpokenStamp,
  formatSpokenDay,
} from '../dateline';

describe('dateline', () => {
  it('prints the whole line in league time', () => {
    expect(
      formatDateline({
        week: 8,
        date: '2026-12-10T23:30:00Z',
        checkIn: '2026-12-10T23:30:00Z',
        start: '2026-12-11T00:00:00Z',
      })
    ).toBe('WK 08 · THU 12.10.26 · CHECK-IN 6:30 · START 7:00');
  });

  it('leaves out the parts it does not know', () => {
    expect(formatDateline({ date: '2026-12-10T23:30:00Z' })).toBe('THU 12.10.26');
    expect(formatDateline({ date: '2026-12-10T23:30:00Z', week: 0, checkIn: 'nope' })).toBe(
      'THU 12.10.26'
    );
  });

  it('returns null for a date it cannot read', () => {
    expect(formatDateline({ date: 'not a date' })).toBeNull();
    expect(formatDatelineDay('not a date')).toBeNull();
    expect(formatDatelineTime('not a date')).toBeNull();
  });

  it('prints a local calendar day without a time zone shift', () => {
    expect(formatLocalDatelineDay(new Date(2026, 11, 10))).toBe('THU 12.10.26');
  });

  it('prints any shown date as the dateline day', () => {
    expect(formatDatelineDate(new Date(2026, 11, 10))).toBe('THU 12.10.26');
    // A date-only string stays on its own day in every time zone.
    expect(formatDatelineDate('2026-09-04')).toBe('FRI 09.04.26');
  });

  it('gives the fallback for a missing or unreadable date', () => {
    expect(formatDatelineDate(null, 'unknown date')).toBe('unknown date');
    expect(formatDatelineDate('', 'none')).toBe('none');
    expect(formatDatelineDate('not a date', 'none')).toBe('none');
    expect(formatDatelineDate(null)).toBe('');
  });

  it('prints a last meeting as a month in league time, or as a playoff season', () => {
    // 8:30 PM on October 31 in the league is already November in UTC.
    expect(formatLastMeeting({ date: '2026-11-01T00:30:00Z' })).toBe('October 2026');
    expect(formatLastMeeting({ playoffSeason: 'Fall 2026' })).toBe('Fall 2026 playoffs');
    expect(formatLastMeeting({ date: 'not a date' })).toBeNull();
    expect(formatLastMeeting(null)).toBeNull();
  });

  it('prints a month for season ranges', () => {
    expect(formatDatelineMonth(new Date(2026, 11, 10))).toBe('DEC 2026');
    expect(formatDatelineMonth(null, '-')).toBe('-');
  });

  it('says the day in words for screen readers, in league time', () => {
    expect(formatSpokenDay('2026-12-11T01:00:00Z')).toBe('Thursday, December 10');
    expect(formatSpokenDay('2026-12-10')).toBe('Thursday, December 10');
    expect(formatSpokenDay('nope')).toBeNull();
  });

  it('says local days and stamps in words for screen readers', () => {
    expect(formatLocalSpokenDay(new Date(2026, 11, 10))).toBe('Thursday, December 10, 2026');
    expect(formatLocalSpokenStamp(new Date(2026, 11, 10, 19, 42).toISOString())).toBe(
      'Thursday, December 10, 2026, 7:42 PM'
    );
    expect(formatLocalSpokenStamp('nope')).toBeNull();
  });

  it('adds a clock time to the day for saved-at stamps', () => {
    expect(formatDatelineStamp(new Date(2026, 11, 10, 19, 42))).toBe('THU 12.10.26 · 7:42 PM');
    expect(formatDatelineStamp(null, '-')).toBe('-');
    expect(formatLeagueDatelineStamp('2026-12-11T00:42:00Z')).toBe('THU 12.10.26 · 7:42 PM');
    expect(formatLeagueDatelineStamp('nope')).toBeNull();
  });
});
