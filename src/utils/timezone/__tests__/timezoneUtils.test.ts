import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  createEveningAwareDateRange,
  extractTimeSlotFromUTC,
  formatLeagueTimeString,
  formatTimeString,
  getLeagueMidnightUtc,
  getLeagueTimeUtc,
  parseTimeString,
} from '@/utils/timezone';

describe('timezone utilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { label: 'empty input', input: '', expected: { hours: 0, minutes: 0 } },
    { label: 'invalid format', input: 'not-a-time', expected: { hours: 0, minutes: 0 } },
    { label: '12-hour pm', input: '7:30 PM', expected: { hours: 19, minutes: 30 } },
    { label: '12 AM edge', input: '12:05 AM', expected: { hours: 0, minutes: 5 } },
    { label: '24-hour style', input: '21:45', expected: { hours: 21, minutes: 45 } },
  ])('parseTimeString: $label', ({ input, expected }) => {
    expect(parseTimeString(input)).toEqual(expected);
  });

  it.each([
    { hours: 0, minutes: 5, use24Hour: false, expected: '12:05 AM' },
    { hours: 13, minutes: 45, use24Hour: false, expected: '1:45 PM' },
    { hours: 6, minutes: 0, use24Hour: true, expected: '06:00' },
  ])('formatTimeString %#', ({ hours, minutes, use24Hour, expected }) => {
    expect(formatTimeString(hours, minutes, use24Hour)).toBe(expected);
  });

  // The range is built from the date's LOCAL calendar day, so the input is built
  // from the local clock too. Parsed from a UTC string it named a different day
  // east of UTC, and the assertion moved with the runner's timezone.
  it('createEveningAwareDateRange spans selected day through following UTC day', () => {
    const date = new Date(2026, 9, 31, 12, 0, 0);
    const range = createEveningAwareDateRange(date);

    expect(range).toEqual({
      startDate: new Date('2026-10-31T00:00:00.000Z'),
      endDate: new Date('2026-11-01T23:59:59.000Z'),
    });
  });

  /** Make the shared slot formatter report the given hour and minute parts. */
  const mockClockParts = (hour: string | null, minute: string): void => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockReturnValue([
      ...(hour === null ? [] : [{ type: 'hour' as const, value: hour }]),
      { type: 'literal' as const, value: ':' },
      { type: 'minute' as const, value: minute },
    ]);
  };

  it('extractTimeSlotFromUTC returns exact slots', () => {
    mockClockParts('19', '30');

    expect(extractTimeSlotFromUTC('2026-03-01T00:00:00.000Z')).toBe('7:30 PM');
  });

  it.each([
    { hour: '17', minute: '10', expected: '5:00 PM' },
    { hour: '17', minute: '20', expected: '5:30 PM' },
    { hour: '17', minute: '40', expected: '5:30 PM' },
    { hour: '17', minute: '50', expected: '6:00 PM' },
    { hour: '18', minute: '50', expected: '7:00 PM' },
    { hour: '19', minute: '20', expected: '7:30 PM' },
    { hour: '19', minute: '50', expected: '8:00 PM' },
    { hour: '20', minute: '20', expected: '8:30 PM' },
    { hour: '18', minute: '10', expected: '6:00 PM' },
    { hour: '18', minute: '20', expected: '6:30 PM' },
    { hour: '18', minute: '40', expected: '6:30 PM' },
    { hour: '21', minute: '10', expected: '9:00 PM' },
    { hour: '21', minute: '20', expected: '9:30 PM' },
    { hour: '21', minute: '50', expected: '10:00 PM' },
    { hour: '15', minute: '00', expected: '5:00 PM' },
    { hour: '24', minute: '05', expected: '5:00 PM' },
    { hour: null, minute: '05', expected: 'No Time' },
  ])('extractTimeSlotFromUTC normalization for $hour:$minute', ({ hour, minute, expected }) => {
    mockClockParts(hour, minute);

    expect(extractTimeSlotFromUTC(new Date('2026-03-01T00:00:00.000Z'))).toBe(expected);
  });

  it('extractTimeSlotFromUTC ignores locale-specific day-period text', () => {
    mockClockParts('19', '30');

    expect(extractTimeSlotFromUTC(new Date('2026-03-01T00:00:00.000Z'))).toBe('7:30 PM');
  });

  it('extractTimeSlotFromUTC gives No Time for an invalid date', () => {
    expect(extractTimeSlotFromUTC(new Date('not a date'))).toBe('No Time');
  });

  it.each([
    {
      label: 'January EST midnight',
      year: 2026,
      month: 1,
      day: 15,
      expected: '2026-01-15T05:00:00.000Z',
    },
    {
      label: 'July EDT midnight',
      year: 2026,
      month: 7,
      day: 15,
      expected: '2026-07-15T04:00:00.000Z',
    },
  ])('getLeagueMidnightUtc returns correct UTC for $label', ({ year, month, day, expected }) => {
    expect(getLeagueMidnightUtc(year, month, day).toISOString()).toBe(expected);
  });
});

// These blocks must not be nested inside the ones above that stub
// Intl.DateTimeFormat: those stubs expose only format() and resolvedOptions(),
// and everything here needs the real formatToParts().
describe('league wall-clock conversions', () => {
  // An 8:30 PM league match is stored on the next UTC day, and the offset is a
  // different hour in winter than in summer, so both halves have to be measured
  // at the target instant rather than assumed.
  it.each([
    { label: 'EDT evening', y: 2026, m: 8, d: 20, h: 19, mi: 0, iso: '2026-08-20T23:00:00.000Z' },
    { label: 'EST evening', y: 2026, m: 1, d: 15, h: 18, mi: 30, iso: '2026-01-15T23:30:00.000Z' },
    {
      label: 'late slot rolling into the next UTC day',
      y: 2026,
      m: 8,
      d: 20,
      h: 20,
      mi: 30,
      iso: '2026-08-21T00:30:00.000Z',
    },
    {
      label: 'the day the clocks go forward',
      y: 2026,
      m: 3,
      d: 8,
      h: 18,
      mi: 30,
      iso: '2026-03-08T22:30:00.000Z',
    },
    {
      label: 'the day the clocks go back',
      y: 2026,
      m: 11,
      d: 1,
      h: 18,
      mi: 30,
      iso: '2026-11-01T23:30:00.000Z',
    },
  ])('getLeagueTimeUtc places $label', ({ y, m, d, h, mi, iso }) => {
    expect(getLeagueTimeUtc(y, m, d, h, mi).toISOString()).toBe(iso);
  });

  it('getLeagueTimeUtc at no hour is getLeagueMidnightUtc', () => {
    expect(getLeagueTimeUtc(2026, 7, 15).toISOString()).toBe(
      getLeagueMidnightUtc(2026, 7, 15).toISOString()
    );
  });

  // This suite runs in UTC, where the browser-clock answers would be 11:00 PM,
  // 11:30 PM and 12:30 AM. So these assertions fail loudly if the form is ever
  // put back on the viewer's clock.
  it.each([
    { iso: '2026-08-20T23:00:00.000Z', slot: '7:00 PM' },
    { iso: '2026-01-15T23:30:00.000Z', slot: '6:30 PM' },
    { iso: '2026-08-21T00:30:00.000Z', slot: '8:30 PM' },
  ])('formatLeagueTimeString reads $iso as $slot', ({ iso, slot }) => {
    expect(formatLeagueTimeString(new Date(iso))).toBe(slot);
  });

  it('formatLeagueTimeString gives no slot for a date it cannot read', () => {
    expect(formatLeagueTimeString(new Date('not a date'))).toBe('');
  });

  it('formatLeagueTimeString round-trips getLeagueTimeUtc', () => {
    expect(formatLeagueTimeString(getLeagueTimeUtc(2026, 8, 20, 20, 30))).toBe('8:30 PM');
  });

  // Doug, 2026-12: every viewer sees league times, so the schedule's slot
  // headers read league time too. 23:00Z on 20 Aug 2026 is 7 PM EDT; a function
  // still on the runner's clock (UTC here) would answer 11:00 PM.
  it('reads extractTimeSlotFromUTC in league time', () => {
    expect(extractTimeSlotFromUTC(new Date('2026-08-20T23:00:00.000Z'))).toBe('7:00 PM');
  });
});

// League slots stored as UTC instants. The EDT week is the first Thursday after
// daylight saving time starts (Sun 8 Mar 2026); the EST week the first after it
// ends (Sun 1 Nov 2026).
const SLOT_CASES = [
  { name: '6:30 PM EDT Thu 12 Mar 2026', iso: '2026-03-12T22:30:00.000Z', slot: '6:30 PM' },
  { name: '7:30 PM EDT Thu 12 Mar 2026', iso: '2026-03-12T23:30:00.000Z', slot: '7:30 PM' },
  { name: '9:00 PM EDT Thu 12 Mar 2026', iso: '2026-03-13T01:00:00.000Z', slot: '9:00 PM' },
  { name: '6:30 PM EST Thu 5 Nov 2026', iso: '2026-11-05T23:30:00.000Z', slot: '6:30 PM' },
  { name: '7:30 PM EST Thu 5 Nov 2026', iso: '2026-11-06T00:30:00.000Z', slot: '7:30 PM' },
  { name: '9:00 PM EST Thu 5 Nov 2026', iso: '2026-11-06T02:00:00.000Z', slot: '9:00 PM' },
];

describe.each(['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'])(
  'extractTimeSlotFromUTC on a device in %s',
  (zone) => {
    const originalTz = process.env.TZ;
    beforeAll(() => {
      process.env.TZ = zone;
    });
    afterAll(() => {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    });

    it.each(SLOT_CASES)('puts $name in the $slot slot', ({ iso, slot }) => {
      expect(extractTimeSlotFromUTC(iso)).toBe(slot);
    });
  }
);
