import type { ChampionshipBadgeMetadata, TeamBadgeEvent } from '@/types/badges';

/**
 * The facts a championship seal prints (place, division, season), kept out of
 * PaperBadge.tsx so that file exports only components. TeamBadge uses them for
 * the seal's accessible name.
 */

export type Placement = 'champion' | 'runner_up' | 'third_place';

export const PLACEMENTS: ReadonlyArray<readonly [Placement, string]> = [
  ['champion', 'Champion'],
  ['runner_up', 'Runner-up'],
  ['third_place', 'Third place'],
];

const DIVISION_SHORT: ReadonlyArray<readonly [string, string]> = [
  ['recreational', 'Rec'],
  ['intermediate', 'Int'],
  ['competitive', 'Comp'],
];

export const placementOf = (badgeType: string): Placement | undefined =>
  PLACEMENTS.find(([key]) => badgeType.includes(key))?.[0];

const shortDivision = (name: string): string =>
  DIVISION_SHORT.reduce((text, [long, short]) => text.replace(new RegExp(long, 'i'), short), name);

/**
 * The season a seal names: its linked season's name, else the name saved in
 * the badge metadata (`season_name`, older ones `season`), else ''. Some old
 * titles saved no season name, so without the linked name two titles of one
 * kind read the same.
 */
export const sealSeasonName = (badge: TeamBadgeEvent): string => {
  if (badge.season_name) return badge.season_name;
  const meta = (badge.metadata ?? {}) as Record<string, unknown>;
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  return text(meta.season_name) || text(meta.season);
};

/**
 * The short division and the season a seal prints, for example "Int High" and
 * "Fall 2025". Uses the badge metadata, else the badge type; the season from
 * sealSeasonName, else the year the badge was given.
 */
export const sealFacts = (badge: TeamBadgeEvent): { division: string; season: string } => {
  // Saved badges use `division` (the type names it `division_name`).
  const meta = (badge.metadata ?? {}) as Partial<ChampionshipBadgeMetadata> & {
    division?: string;
  };
  const division = shortDivision(
    meta.division_name ||
      meta.division ||
      DIVISION_SHORT.find(([long]) => badge.badge_type.includes(long))?.[0] ||
      ''
  );
  const season = sealSeasonName(badge) || String(new Date(badge.awarded_at).getFullYear());
  return { division, season };
};

/**
 * The accessible name of a large seal, in the words printed on it: "Champion,
 * Int High, Fall 2025". The seal's own text is hidden from screen readers, so
 * a voice-control user who says the printed words still finds the button.
 * Null for a badge that is not a championship seal.
 */
export const largeSealName = (badge: TeamBadgeEvent): string | null => {
  const placement = placementOf(badge.badge_type);
  if (!placement) return null;
  const word = PLACEMENTS.find(([key]) => key === placement)?.[1] ?? '';
  const { division, season } = sealFacts(badge);
  return [word, division, season].filter(Boolean).join(', ');
};
