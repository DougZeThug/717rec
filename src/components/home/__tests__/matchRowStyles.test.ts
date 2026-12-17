import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { matchDateParts } from '../matchRowStyles';
import { formatDate, formatTime } from '../utils';

// League dates and times print in league time (America/New_York) whatever zone
// the device is in. Node reads process.env.TZ again whenever it changes.
const ZONES = ['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'];

// Each fixture is a Thursday league game, stored as a UTC instant.
const CASES = [
  {
    name: '9:00 PM Thu 17 Dec 2026 (stored 02:00Z Friday)',
    iso: '2026-12-18T02:00:00.000Z',
    dateline: 'THU 12.17.26',
    short: 'Thu 12.17',
    spoken: 'Thursday, December 17, 2026',
    time: '9:00 PM',
  },
  {
    name: '6:30 PM Thu 17 Dec 2026',
    iso: '2026-12-17T23:30:00.000Z',
    dateline: 'THU 12.17.26',
    short: 'Thu 12.17',
    spoken: 'Thursday, December 17, 2026',
    time: '6:30 PM',
  },
  {
    // First Thursday after daylight saving time ends (Sun 1 Nov 2026): EST, UTC-5.
    name: '9:00 PM Thu 5 Nov 2026 (EST week)',
    iso: '2026-11-06T02:00:00.000Z',
    dateline: 'THU 11.05.26',
    short: 'Thu 11.05',
    spoken: 'Thursday, November 5, 2026',
    time: '9:00 PM',
  },
  {
    // First Thursday after daylight saving time starts (Sun 8 Mar 2026): EDT, UTC-4.
    name: '9:00 PM Thu 12 Mar 2026 (EDT week)',
    iso: '2026-03-13T01:00:00.000Z',
    dateline: 'THU 03.12.26',
    short: 'Thu 03.12',
    spoken: 'Thursday, March 12, 2026',
    time: '9:00 PM',
  },
];

describe.each(ZONES)('league times on a device in %s', (zone) => {
  const originalTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = zone;
  });
  afterAll(() => {
    process.env.TZ = originalTz;
  });

  it.each(CASES)('matchDateParts prints $name in league time', (c) => {
    expect(matchDateParts(c.iso)).toEqual({
      formattedDate: c.dateline,
      shortDate: c.short,
      spokenDate: c.spoken,
      formattedTime: c.time,
    });
  });

  it.each(CASES)('formatDate and formatTime print $name in league time', (c) => {
    expect(formatDate(c.iso)).toBe(c.dateline);
    expect(formatTime(c.iso)).toBe(c.time);
  });
});

describe('fallbacks', () => {
  it('prints Date TBD for a match with no usable date', () => {
    const empty = {
      formattedDate: 'Date TBD',
      shortDate: 'Date TBD',
      spokenDate: null,
      formattedTime: null,
    };
    expect(matchDateParts(undefined)).toEqual(empty);
    expect(matchDateParts('not a date')).toEqual(empty);
  });

  it('prints nothing for an unreadable date in the pending-score list', () => {
    expect(formatDate('not a date')).toBe('');
    expect(formatTime('not a date')).toBe('');
  });
});
