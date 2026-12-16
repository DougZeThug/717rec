import { format, isValid, parseISO } from 'date-fns';

import { formatDatelineDate, formatLocalSpokenDay } from '@/utils/dateline';

/** date-fns pattern of the short day the match card prints ("Thu 12.17"). */
export const SHORT_DAY_PATTERN = 'EEE MM.dd';

// Human-readable date/time parts for a match, or sensible fallbacks.
export const matchDateParts = (dateStr: string | undefined) => {
  const matchDate = dateStr ? parseISO(dateStr) : null;
  const isValidDate = matchDate && isValid(matchDate);
  return {
    formattedDate: isValidDate ? formatDatelineDate(matchDate) : 'Date TBD',
    shortDate: isValidDate ? format(matchDate, SHORT_DAY_PATTERN) : 'Date TBD',
    spokenDate: isValidDate ? formatLocalSpokenDay(matchDate) : null,
    formattedTime: isValidDate ? format(matchDate, 'h:mm a') : null,
  };
};
