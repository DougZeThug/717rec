import { formatLocalDatelineDay } from '@/utils/dateline';
import { errorLog } from '@/utils/logger';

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

    // The dateline day ("TUE 04.28.26"), the one date style of the app.
    return formatLocalDatelineDay(new Date(year, month, day));
  } catch (error) {
    errorLog('Error formatting schedule date:', error);
    return '';
  }
};
