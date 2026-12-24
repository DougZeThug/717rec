import type { RankingSortField } from '@/utils/rankingUtils';

/**
 * Whether the rank a row prints is the overall Power rank.
 *
 * The arrows count places moved in that one ranking. Beside a division rank, or
 * a rank by another column, an arrow would describe a number that is not there.
 */
export const readsOverallPower = (
  sort: { field: RankingSortField; direction: 'asc' | 'desc' },
  allTeams: boolean
): boolean => allTeams && sort.field === 'powerScore' && sort.direction === 'desc';

/** What the arrows count, for the places where they stand beside another rank. */
export const OVERALL_POWER_CHANGE = 'Overall Power change';
