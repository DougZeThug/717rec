import { format, isValid, parseISO } from 'date-fns';

import { formatDatelineDay, formatLocalSpokenDay } from '@/utils/dateline';
import { leagueNightKey } from '@/utils/leagueNight';
import { formatLeagueTimeString } from '@/utils/timezone';

/** date-fns pattern of the short day the match card prints ("Thu 12.17"). */
export const SHORT_DAY_PATTERN = 'EEE MM.dd';

// Human-readable date/time parts for a match, or sensible fallbacks.
// League time (America/New_York), not the device clock: a 9 PM Thursday game is
// stored as 02:00 UTC Friday, and every viewer must see Thursday, 9:00 PM.
export const matchDateParts = (dateStr: string | undefined) => {
  const matchDate = dateStr ? parseISO(dateStr) : null;
  const nightKey = matchDate && isValid(matchDate) ? leagueNightKey(dateStr) : null;
  if (!matchDate || !nightKey) {
    return {
      formattedDate: 'Date TBD',
      shortDate: 'Date TBD',
      spokenDate: null,
      formattedTime: null,
    };
  }
  // The league calendar day as a local date, so date-fns prints that day.
  const night = parseISO(nightKey);
  return {
    formattedDate: formatDatelineDay(matchDate) ?? 'Date TBD',
    shortDate: format(night, SHORT_DAY_PATTERN),
    spokenDate: formatLocalSpokenDay(night),
    formattedTime: formatLeagueTimeString(matchDate) || null,
  };
};
