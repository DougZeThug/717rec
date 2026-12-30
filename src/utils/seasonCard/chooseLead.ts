/** Which story a card opens with. The menu holds them all: this picks one. */
import type { SeasonCardOption } from './buildSeasonCard';

/**
 * The kinds of story, the most telling one first. The order is about the
 * evidence: what a whole season or a playoff path proves stands over one night,
 * and one night over one match.
 */
const KINDS = [
  /** The title. */
  'title',
  /** The way to the final, with every playoff result known. */
  'final',
  /** A bad start or season, and what came after it. */
  'turn',
  /** Three or more matches on one night, all won. */
  'big-night',
  /** Something that held over many matches. */
  'pattern',
  /** The first win, after three or more losses. */
  'first-win',
  /** A win over the champion of the same division or a higher one. */
  'upset',
  /** A win over the champion of a lower division. */
  'win',
  /** The usual two matches of a night, both won. */
  'night',
] as const;

export type Evidence = (typeof KINDS)[number];

/**
 * The key of the first story: the strongest kind, and in one kind the first of
 * the menu. The same results always give the same answer. With no story of any
 * kind it is the plain record.
 */
export const chooseLead = (options: readonly SeasonCardOption[]): string =>
  KINDS.flatMap((kind) => options.filter(({ evidence }) => evidence === kind))[0]?.key ?? 'record';
