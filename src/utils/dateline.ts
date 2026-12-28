/**
 * The one printed dateline format of the paper look ("Badges + small print"
 * study, Dec 2026):
 *
 *   WK 08 · THU 12.10.26 · CHECK-IN 6:30 · START 7:00
 *
 * Every part except the date is optional, so a page shows only what it knows.
 * `formatDateline`, `formatDatelineDay`, `formatLeagueDatelineStamp`,
 * `formatLeagueDate`, `formatLastMeeting` and `formatSpokenDay` read league time
 * (America/New_York).
 * `formatDatelineDate`, `formatDatelineStamp`, `formatDatelineMonth` and
 * `formatLocalDatelineDay` read local time, like the old display formats did.
 */

import { format } from 'date-fns';

import type { LastMeeting } from '@/types/headToHead';
import { formatWithPattern } from '@/utils/formatDateSafe';

const LEAGUE_TIME_ZONE = 'America/New_York';

/** date-fns pattern of the dateline day. Upper-case the result. */
const DATELINE_DAY_PATTERN = 'EEE MM.dd.yy';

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
  format(date, DATELINE_DAY_PATTERN).toUpperCase();

/** "Thursday, December 10, 2026" for screen readers, for a local date. */
export const formatLocalSpokenDay = (date: Date): string => format(date, 'EEEE, MMMM d, yyyy');

/** "Thursday, December 10, 2026, 7:42 PM" for screen readers. Local time. */
export const formatLocalSpokenStamp = (value: string): string | null => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : format(date, 'EEEE, MMMM d, yyyy, h:mm a');
};

type DateInput = string | number | Date | null | undefined;

/** Formats and upper-cases; a missing or unreadable date gives the fallback. */
const formatUpper = (value: DateInput, pattern: string, fallback: string): string => {
  try {
    const text = formatWithPattern(value, pattern);
    return text ? text.toUpperCase() : fallback;
  } catch {
    // date-fns throws a RangeError for an invalid date.
    return fallback;
  }
};

/**
 * "THU 12.10.26" for any date the app shows, read in local time like the
 * old formats were. A date-only string ("2026-12-10") stays on its own day.
 * Gives the fallback when there is no date.
 */
export const formatDatelineDate = (value: DateInput, fallback = ''): string =>
  formatUpper(value, DATELINE_DAY_PATTERN, fallback);

/** "THU 12.10.26 · 7:42 PM": a dateline day with a clock time. Local time. */
export const formatDatelineStamp = (value: DateInput, fallback = ''): string =>
  formatUpper(value, `${DATELINE_DAY_PATTERN}'${DATELINE_SEPARATOR}'h:mm a`, fallback);

/** The same stamp read in league time, for instants from the server. */
export const formatLeagueDatelineStamp = (value: Date | string): string | null => {
  const day = formatDatelineDay(value);
  const date = toDate(value);
  if (!day || !date) return null;
  const parts = partsOf(date, { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${day}${DATELINE_SEPARATOR}${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
};

/** "DEC 2026", for a month (season ranges). Local time. */
export const formatDatelineMonth = (value: DateInput, fallback = ''): string =>
  formatUpper(value, 'MMM yyyy', fallback);

const LEAGUE_MONTH = new Intl.DateTimeFormat('en-US', {
  timeZone: LEAGUE_TIME_ZONE,
  month: 'long',
  year: 'numeric',
});

/** "October 2026" in league time. */
const formatLeagueMonth = (value: Date | string): string | null => {
  const date = toDate(value);
  return date && LEAGUE_MONTH.format(date);
};

const LEAGUE_DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: LEAGUE_TIME_ZONE,
  dateStyle: 'long',
});

/** "October 22, 2026" in league time. */
export const formatLeagueDate = (value: Date | string): string | null => {
  const date = toDate(value);
  return date && LEAGUE_DATE.format(date);
};

/**
 * "October 2026", or "Fall 2026 playoffs" when the teams last met in the
 * playoffs: the league stores no played date for a playoff match.
 */
export const formatLastMeeting = (meeting: LastMeeting | null): string | null => {
  if (!meeting) return null;
  return meeting.playoffSeason === undefined
    ? formatLeagueMonth(meeting.date)
    : `${meeting.playoffSeason} playoffs`;
};

const SPOKEN_DAY = new Intl.DateTimeFormat('en-US', {
  timeZone: LEAGUE_TIME_ZONE,
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});

/**
 * "Thursday, December 10": the dateline day in words, for screen readers
 * (a reader says "12.10.26" as numbers). League time.
 */
export const formatSpokenDay = (value: Date | string): string | null => {
  // A date-only key ("2026-12-10") is a calendar day: read it at noon UTC so
  // league time does not move it to the day before.
  const date = toDate(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value
  );
  if (!date) return null;
  return SPOKEN_DAY.format(date);
};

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
