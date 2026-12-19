import { describe, expect, it } from 'vitest';

import { formatSeasonDates } from '../seasonDates';

describe('formatSeasonDates', () => {
  it('prints the real days of a season inside one year', () => {
    expect(formatSeasonDates('2025-04-24', '2025-06-05')).toBe('APR 24 – JUN 5, 2025');
  });

  it('names both years when a season crosses New Year', () => {
    expect(formatSeasonDates('2025-12-04', '2026-01-15')).toBe('DEC 4, 2025 – JAN 15, 2026');
  });

  it('keeps a date-only value on its own day, whatever the time zone', () => {
    // Read as UTC midnight, 2026-10-01 would print SEP 30 west of London.
    expect(formatSeasonDates('2026-10-01', '2026-12-02')).toBe('OCT 1 – DEC 2, 2026');
  });

  it('says "from" when the season has no end date yet', () => {
    expect(formatSeasonDates('2026-10-01', null)).toBe('FROM OCT 1, 2026');
  });

  it('prints one day once', () => {
    expect(formatSeasonDates('2026-10-01', '2026-10-01')).toBe('OCT 1, 2026');
  });

  it('gives nothing without a readable start date', () => {
    expect(formatSeasonDates(null, '2026-10-01')).toBeNull();
    expect(formatSeasonDates('', null)).toBeNull();
    expect(formatSeasonDates('not a date', null)).toBeNull();
  });
});
