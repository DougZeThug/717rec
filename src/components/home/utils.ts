import { formatDatelineDate } from '@/utils/dateline';

/**
 * Format a date as the dateline day ("THU 12.10.26")
 */
export const formatDate = (dateString: string) => formatDatelineDate(new Date(dateString));

/**
 * Format time to display in Hour:Minute AM/PM format
 */
export const formatTime = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};
