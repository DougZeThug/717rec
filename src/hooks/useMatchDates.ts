import { useMemo } from 'react';

import { Match } from '@/types';
import { leagueNightKey } from '@/utils/leagueNight';
import { errorLog } from '@/utils/logger';

/**
 * Hook to extract unique dates that have scheduled matches.
 * Returns a Set of league nights as 'yyyy-MM-dd' strings.
 *
 * A night is the match's date in league time (America/New_York), whatever zone
 * the phone is in, so the date strip puts a 9 PM Thursday game on Thursday
 * for every viewer.
 */
export const useMatchDates = (matchesData: Match[] | undefined): Set<string> => {
  return useMemo(() => {
    if (!matchesData) return new Set<string>();

    const matchDates = new Set<string>();
    matchesData.forEach((match) => {
      if (!match.date) return;
      const dateStr = leagueNightKey(match.date);
      if (dateStr) matchDates.add(dateStr);
      else errorLog('Failed to parse match date "%s"', match.date);
    });

    return matchDates;
  }, [matchesData]);
};
