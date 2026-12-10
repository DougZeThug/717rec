import { errorLog } from '@/utils/logger';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Format date for display in schedule UI
 */
export const formatScheduleDate = (date: Date | null): string => {
  if (!date) return '';

  try {
    // Read the date entirely in UTC so the formatted output does not depend
    // on the runner's local timezone.
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();
    const weekday = new Date(Date.UTC(year, month, day)).getUTCDay();

    // The dateline day ("TUE 04.28.26"), the one date style of the app.
    const pad = (n: number) => String(n).padStart(2, '0');
    const dayName = WEEKDAYS[weekday].slice(0, 3).toUpperCase();
    return `${dayName} ${pad(month + 1)}.${pad(day)}.${pad(year % 100)}`;
  } catch (error) {
    errorLog('Error formatting schedule date:', error);
    return '';
  }
};
