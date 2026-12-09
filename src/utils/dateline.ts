/**
 * The one printed dateline format of the paper look ("Badges + small print"
 * study, Dec 2026):
 *
 *   WK 08 · THU 12.10.26 · CHECK-IN 6:30 · START 7:00
 *
 * Every part except the date is optional, so a page shows only what it knows.
 * Times and dates are read in league time (America/New_York).
 */

import { format } from 'date-fns';

const LEAGUE_TIME_ZONE = 'America/New_York';

const DATELINE_SEPARATOR = ' · ';

interface DatelineParts {
  /** The day itself: a Date, or an ISO timestamp. */
  date: Date | string;
  /** League week number. Left out when the page does not know it. */
  week?: number | null;
  /** Check-in time as an ISO timestamp. */
  checkIn?: string | null;
  /** Start time as an ISO timestamp. */
  start?: string | null;
}

const toDate = (value: Date | string): Date | null => {
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? null : date;
};

const partsOf = (date: Date, options: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: LEAGUE_TIME_ZONE, ...options })
      .formatToParts(date)
      .map((part) => [part.type, part.value])
  );

/** "THU 12.10.26" */
export const formatDatelineDay = (value: Date | string): string | null => {
  const date = toDate(value);
  if (!date) return null;
  const parts = partsOf(date, {
    weekday: 'short',
    month: '2-digit',
    day: '2-digit',
    year: '2-digit',
  });
  return `${parts.weekday.toUpperCase()} ${parts.month}.${parts.day}.${parts.year}`;
};

/**
 * "THU 12.10.26" for a calendar day that is already a local date (a schedule
 * day group), so no time zone shift can move it to the day before.
 */
export const formatLocalDatelineDay = (date: Date): string =>
  format(date, 'EEE MM.dd.yy').toUpperCase();

/** "6:30" (league nights are in the evening, so no AM/PM). */
export const formatDatelineTime = (value: string): string | null => {
  const date = toDate(value);
  if (!date) return null;
  const parts = partsOf(date, { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${parts.hour}:${parts.minute}`;
};

/** The whole dateline, or null when the date cannot be read. */
export const formatDateline = ({ date, week, checkIn, start }: DatelineParts): string | null => {
  const day = formatDatelineDay(date);
  if (!day) return null;

  const parts: string[] = [];
  if (week != null && week > 0) parts.push(`WK ${String(week).padStart(2, '0')}`);
  parts.push(day);
  const checkInTime = checkIn ? formatDatelineTime(checkIn) : null;
  if (checkInTime) parts.push(`CHECK-IN ${checkInTime}`);
  const startTime = start ? formatDatelineTime(start) : null;
  if (startTime) parts.push(`START ${startTime}`);

  return parts.join(DATELINE_SEPARATOR);
};
