import { formatWithPattern } from '@/utils/formatDateSafe';

/**
 * A season's stored dates as the History card prints them, upper-case like
 * the paper dateline: "APR 24 – JUN 5, 2025", or "DEC 4, 2025 – JAN 15, 2026"
 * across a new year. Only a start: "FROM OCT 1, 2026". The dates are the
 * season's own start_date and end_date (date-only, so no time zone can move
 * them a day). Null when there is no readable start date.
 */
export const formatSeasonDates = (
  startDate: string | null | undefined,
  endDate: string | null | undefined
): string | null => {
  try {
    const start = formatWithPattern(startDate, 'MMM d, yyyy');
    if (!start) return null;
    const end = formatWithPattern(endDate, 'MMM d, yyyy');
    if (!end) return `From ${start}`.toUpperCase();
    if (start === end) return start.toUpperCase();
    const sameYear = formatWithPattern(startDate, 'yyyy') === formatWithPattern(endDate, 'yyyy');
    const shortStart = sameYear ? formatWithPattern(startDate, 'MMM d') : start;
    return `${shortStart} – ${end}`.toUpperCase();
  } catch {
    // date-fns throws a RangeError for an unreadable date.
    return null;
  }
};
