/**
 * Format utility functions for timezone display
 */

import { errorLog, timezoneLog } from '@/utils/logger';

/**
 * Format time string components (hours/minutes) to a standardized time string
 */
export const formatTimeString = (hours: number, minutes: number, use24Hour = false): string => {
  if (use24Hour) {
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  }

  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12; // Convert 0 to 12 for 12 AM

  return `${hour12}:${minutes.toString().padStart(2, '0')} ${period}`;
};

// Built once: constructing an Intl.DateTimeFormat is slow and this runs for
// every match on the schedule. It reads the league clock (America/New_York),
// so every viewer sees the slot the league posted: a 6:30 PM game is the
// 6:30 PM slot in Los Angeles and Tokyo too (Doug, 2026-12). Matching on
// Intl's own 12-hour text breaks in locales that write 'p. m.' or use
// non-Latin digits, so the slot label is rebuilt from numeric parts instead.
const SLOT_CLOCK_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
  hour12: false,
  numberingSystem: 'latn',
});

/**
 * Extract a standardized time slot from a UTC date, read in league time
 * (America/New_York) whatever zone the viewer is in.
 * Useful for grouping matches by time slot
 */
export const extractTimeSlotFromUTC = (date: Date | string): string => {
  try {
    // Convert to Date object if string is passed
    const dateObj = typeof date === 'string' ? new Date(date) : date;

    // Read hours/minutes from formatToParts, not from Intl's localized text.
    const parts = SLOT_CLOCK_FORMATTER.formatToParts(dateObj);

    /** Read one numeric part (hour or minute) from the formatted parts, or NaN. */
    const read = (type: string): number =>
      Number(parts.find((part) => part.type === type)?.value ?? NaN);

    // Some ICU builds report midnight as hour 24 under hour12: false.
    const hours = read('hour') % 24;
    const minutes = read('minute');
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return 'No Time';

    const formattedTime = formatTimeString(hours, minutes);

    timezoneLog('Extracted time slot from UTC date', {
      input: typeof date === 'string' ? date : date.toISOString(),
      output: formattedTime,
    });

    // UPDATED: Standard time slots now include 5:00 PM
    const timeSlots = [
      '5:00 PM',
      '5:30 PM',
      '6:00 PM',
      '6:30 PM',
      '7:00 PM',
      '7:30 PM',
      '8:00 PM',
      '8:30 PM',
      '9:00 PM',
      '9:30 PM',
      '10:00 PM',
    ];

    // Find exact match first
    if (timeSlots.includes(formattedTime)) {
      return formattedTime;
    }

    // If no exact match, try to find the closest time slot
    // This helps with slight time variations due to timezone conversion
    // Minutes since 5:00 PM, the first standard slot. Earlier times land in it.
    const minutesFromBaseline = (hours - 17) * 60 + minutes;

    // Map to the nearest standard slot at 30-minute intervals
    if (minutesFromBaseline < 15)
      return '5:00 PM'; // up to 5:14 PM
    else if (minutesFromBaseline < 45)
      return '5:30 PM'; // 5:15-5:44 PM
    else if (minutesFromBaseline < 75)
      return '6:00 PM'; // 5:45-6:14 PM
    else if (minutesFromBaseline < 105)
      return '6:30 PM'; // 6:15-6:44 PM
    else if (minutesFromBaseline < 135)
      return '7:00 PM'; // 6:45-7:14 PM
    else if (minutesFromBaseline < 165)
      return '7:30 PM'; // 7:15-7:44 PM
    else if (minutesFromBaseline < 195)
      return '8:00 PM'; // 7:45-8:14 PM
    else if (minutesFromBaseline < 225)
      return '8:30 PM'; // 8:15-8:44 PM
    else if (minutesFromBaseline < 255)
      return '9:00 PM'; // 8:45-9:14 PM
    else if (minutesFromBaseline < 285)
      return '9:30 PM'; // 9:15-9:44 PM
    else return '10:00 PM'; // 9:45 PM and later
  } catch (error) {
    errorLog('Error extracting time slot from UTC date:', error);
    return 'No Time';
  }
};
