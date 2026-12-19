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
 * `published` is the newest edition by season, then week, so in a live season
 * it is the active season's latest published week when that season has one.
 *
 * - In a live season: the edition, when it is the active season's. An older
 *   season's edition gives way to the automatic card, so it is not read as
 *   this season's. This does not look at the automatic recap's week: that
 *   read hides its failures and has no week in the playoffs, which made a
 *   published edition drop off Home with no message.
 * - In the off-season (no active season): the newest edition, which is last
 *   season's final one, with its season named.
 * - When the active season could not be read: the newest edition, dated, so
 *   it is never read as current.
 *
 * `activeSeason` is null for "no active season" and undefined for "unknown".
 */
export const pickHomeRecapEdition = (
  published: RecapEditionWithVersion | null | undefined,
  activeSeason: { id: string } | null | undefined
): HomeRecapEdition | null => {
  if (!published) return null;
  if (!activeSeason) return { edition: published, dated: true };
  return published.edition.season_id === activeSeason.id
    ? { edition: published, dated: false }
    : null;
};
