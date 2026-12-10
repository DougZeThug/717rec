import { describe, expect, it } from 'vitest';

import {
  formatDateline,
  formatDatelineDay,
  formatDatelineTime,
  formatLocalDatelineDay,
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
});
