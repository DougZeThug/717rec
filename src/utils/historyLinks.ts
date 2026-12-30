/**
 * Links to one season on the History page: `/history#season-<id>`.
 *
 * The season card's heading carries the matching id, and the History page
 * scrolls to it and moves focus there when a link like this opens the page
 * (useScrollToLinkedSeason). A plain `/history` link still opens the page at
 * the top, as before.
 */

const SEASON_ANCHOR_PREFIX = 'season-';

/** The id of a season card's heading on the History page. */
export const seasonAnchorId = (seasonId: string): string => `${SEASON_ANCHOR_PREFIX}${seasonId}`;

/** The id of the League Record Book's toggle button on the History page. */
export const RECORD_BOOK_ID = 'record-book';

/** The address of the Record Book: it is open there. */
export const RECORD_BOOK_HREF = `/history#${RECORD_BOOK_ID}`;

/** One night of that season, 'yyyy-MM-dd': the page puts its results under the heading. */
const NIGHT_PARAM = 'night';

/** The address of one season on the History page, or of one league night in it. */
export const historySeasonHref = (seasonId: string, nightKey?: string): string =>
  `/history${nightKey ? `?${NIGHT_PARAM}=${nightKey}` : ''}#${seasonAnchorId(seasonId)}`;

/** The league night a History address names, or null for none or for no real day. */
export const nightFromSearch = (search: string): string | null => {
  const key = new URLSearchParams(search).get(NIGHT_PARAM);
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  // "2026-02-31" has the right shape, but reads as March 3.
  const day = new Date(`${key}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(key) ? key : null;
};

/** The season id a History address names in its hash, or null for none. */
export const seasonIdFromHash = (hash: string): string | null => {
  const prefix = `#${SEASON_ANCHOR_PREFIX}`;
  if (!hash.startsWith(prefix)) return null;
  let id: string;
  try {
    id = decodeURIComponent(hash.slice(prefix.length)).trim();
  } catch {
    // A broken escape such as "%E0": not a season we can find.
    return null;
  }
  return id.length > 0 ? id : null;
};

/** The id of the part a History address names: a season's heading or the Record Book, or null. */
export const linkedPartFromHash = (hash: string): string | null => {
  if (hash === `#${RECORD_BOOK_ID}`) return RECORD_BOOK_ID;
  const seasonId = seasonIdFromHash(hash);
  return seasonId && seasonAnchorId(seasonId);
};
