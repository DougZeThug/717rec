import { formatDatelineDay } from '@/utils/dateline';
import { formatLeagueTimeString } from '@/utils/timezone';

/**
 * Format a date as the dateline day ("THU 12.10.26"), in league time
 * (America/New_York), so every viewer sees the night the match is on.
 */
export const formatDate = (dateString: string) => formatDatelineDay(dateString) ?? '';

/**
 * Format time to display in Hour:Minute AM/PM format ("6:30 PM"), in league
 * time (America/New_York), not the device clock.
 */
export const formatTime = (dateString: string) => {
  const date = new Date(dateString);
  return Number.isNaN(date.getTime()) ? '' : formatLeagueTimeString(date);
};
