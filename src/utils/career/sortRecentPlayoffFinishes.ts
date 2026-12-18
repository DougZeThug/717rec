import type { PlayoffFinish } from './types';

/** How many finishes the "Recent Playoff Finishes" list shows. */
export const RECENT_PLAYOFF_FINISHES_LIMIT = 8;

/**
 * Orders playoff finishes for DISPLAY only: newest season first (by start
 * date), then best rank, then season name so equal rows keep a stable order.
 * A finish with no start date goes last. Season names are only the last
 * tie-break: "Fall 2024" sorts before "Spring 2025" by letter, not by time.
 *
 * Returns a new array; the input stays in its rank order, which the career
 * Power Score reads.
 */
export function sortRecentPlayoffFinishes(finishes: readonly PlayoffFinish[]): PlayoffFinish[] {
  return [...finishes].sort((a, b) => {
    const aDate = a.season_start_date ?? '';
    const bDate = b.season_start_date ?? '';
    if (aDate !== bDate) {
      // Dates are YYYY-MM-DD, so string order is date order. A blank date sorts last.
      if (!aDate) return 1;
      if (!bDate) return -1;
      return aDate < bDate ? 1 : -1;
    }
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.season_name.localeCompare(b.season_name);
  });
}

/** The newest finishes, at most RECENT_PLAYOFF_FINISHES_LIMIT of them. */
export function selectRecentPlayoffFinishes(finishes: readonly PlayoffFinish[]): PlayoffFinish[] {
  return sortRecentPlayoffFinishes(finishes).slice(0, RECENT_PLAYOFF_FINISHES_LIMIT);
}
