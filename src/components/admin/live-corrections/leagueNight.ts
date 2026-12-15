import { format } from 'date-fns';

import { formatDatelineDate } from '@/utils/dateline';

// Lives in utils so the home card's hook can use it too (hooks may not import
// components). Re-exported here so the admin screens keep their import.
export { leagueNightKey } from '@/utils/leagueNight';

/** A `leagueNightKey` written the way the cards and the date picker show it. */
export const formatLeagueNight = (key: string): string => {
  const [year, month, day] = key.split('-').map(Number);
  return formatDatelineDate(new Date(year, month - 1, day));
};

/** The same key for the local-midnight Date `pickDefaultEntryDate` returns. */
export const localDateKey = (date: Date): string => format(date, 'yyyy-MM-dd');
