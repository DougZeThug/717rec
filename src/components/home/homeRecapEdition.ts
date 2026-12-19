import type { RecapEditionWithVersion } from '@/services/recapEditions/RecapEditionService';

/** The published edition Home shows, and whether it needs its season named. */
export interface HomeRecapEdition {
  edition: RecapEditionWithVersion;
  /** Name the season beside the week: it is not this week's recap. */
  dated: boolean;
}

/**
 * Which published edition, if any, the Weekly Recap block shows.
 *
 * - In a live season: only the edition for the active season's latest week
 *   with a final match (`recapWeek`, the week the automatic card would
 *   describe). An older week's edition gives way to the automatic card, so
 *   last week's recap is not read as this week's.
 * - In the off-season (no active season): the newest edition, which is last
 *   season's final one, with its season named.
 * - When the active season could not be read: the newest edition, dated, so
 *   it is never read as current.
 *
 * `activeSeason` is null for "no active season" and undefined for "unknown".
 */
export const pickHomeRecapEdition = (
  published: RecapEditionWithVersion | null | undefined,
  activeSeason: { id: string } | null | undefined,
  recapWeek: number | null | undefined
): HomeRecapEdition | null => {
  if (!published) return null;
  if (!activeSeason) return { edition: published, dated: true };
  const isCurrentWeek =
    published.edition.season_id === activeSeason.id &&
    recapWeek !== null &&
    recapWeek !== undefined &&
    published.edition.week_number === recapWeek;
  return isCurrentWeek ? { edition: published, dated: false } : null;
};
