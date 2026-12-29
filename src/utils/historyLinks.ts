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

/** The address of one season on the History page. */
export const historySeasonHref = (seasonId: string, nightKey?: string): string =>
  `/history${nightKey ? '?date=' + encodeURIComponent(nightKey) : ''}#${seasonAnchorId(seasonId)}`;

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
