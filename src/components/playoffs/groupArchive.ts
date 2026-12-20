import { BRACKET_STATES } from '@/constants/brackets';
import type { ChampionFlag } from '@/services/teamSeasonStats/fetchChampionFlags';
import type { PlayoffBracket } from '@/types/playoffTypes';

import { readBracketStatus } from './bracketStatus';

/** Where one bracket stands, as its row says it. */
export type BracketRowStatus = 'final' | 'live' | 'upcoming' | 'unfinished' | 'legacy';

export interface ArchiveChampion {
  name: string;
  logoUrl: string | null;
}

export interface ArchiveRow {
  bracketId: string;
  /** The bracket's own division ("Intermediate 1"), else its title. */
  label: string;
  status: BracketRowStatus;
  /** Null unless every check in championCheck passes. */
  champion: ArchiveChampion | null;
}

export interface ArchiveGroup {
  /** Null: the bracket names no season, or a season that is gone. */
  seasonId: string | null;
  seasonName: string;
  rows: ArchiveRow[];
}

interface ArchiveSeason {
  id: string;
  name: string;
  start_date: string | null;
}

type ArchiveBracket = Pick<
  PlayoffBracket,
  'id' | 'name' | 'division' | 'state' | 'uses_brackets_manager' | 'seasonId' | 'wbChampion'
>;

export const UNKNOWN_SEASON = 'Season not recorded';

/**
 * A row's status. Legacy: made with an older tool, nothing to draw. Otherwise
 * the list's one rule (bracketStatus.ts); an unfinished bracket outside the
 * season being played is "not finished", never live.
 */
export const bracketRowStatus = (
  bracket: { state?: string | null; uses_brackets_manager?: boolean },
  seasonInPlay: boolean
): BracketRowStatus => {
  if (bracket.uses_brackets_manager === false) return 'legacy';
  return readBracketStatus(bracket.state, seasonInPlay)?.kind ?? 'unfinished';
};

/**
 * Names a bracket's champion only when the stored facts agree: the bracket is
 * completed, it stores a winners-bracket champion T, and T's season row for
 * the bracket's season says champion and not runner-up. Anything missing or
 * in conflict (or the flags not read) names no one. Never a seed or a rank.
 */
export const championCheck = (flags: readonly ChampionFlag[] | undefined) => {
  const titles = new Map<string, boolean>();
  for (const flag of flags ?? []) {
    const key = `${flag.seasonId}|${flag.teamId}`;
    titles.set(key, (titles.get(key) ?? true) && !flag.runnerUp);
  }
  return (bracket: ArchiveBracket): ArchiveChampion | null => {
    const winner = bracket.wbChampion;
    if (bracket.state !== BRACKET_STATES.COMPLETED || !winner || !bracket.seasonId) return null;
    if (titles.get(`${bracket.seasonId}|${winner.id}`) !== true) return null;
    return { name: winner.name, logoUrl: winner.logoUrl };
  };
};

const startTime = (season: ArchiveSeason): number => {
  const time = season.start_date ? Date.parse(season.start_date) : Number.NaN;
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
};

/**
 * Every bracket, grouped by season: newest season first (start date, then
 * name), a season with no start date after the dated ones, and brackets with
 * no known season last. One row per bracket, by its own division name, so
 * Intermediate 1 and 2 stay apart. Pure: the reads live in the hooks.
 */
export const groupArchive = (
  brackets: readonly ArchiveBracket[],
  seasons: readonly ArchiveSeason[],
  options: {
    inPlaySeasonIds: readonly string[];
    championFlags: readonly ChampionFlag[] | undefined;
  }
): ArchiveGroup[] => {
  const seasonById = new Map(seasons.map((season) => [season.id, season]));
  const championOf = championCheck(options.championFlags);
  const rowsBySeason = new Map<string | null, ArchiveRow[]>();

  for (const bracket of brackets) {
    const season = bracket.seasonId ? seasonById.get(bracket.seasonId) : undefined;
    const key = season?.id ?? null;
    const rows = rowsBySeason.get(key) ?? [];
    rows.push({
      bracketId: bracket.id,
      label: bracket.division || bracket.name || 'Bracket',
      status: bracketRowStatus(bracket, key !== null && options.inPlaySeasonIds.includes(key)),
      champion: championOf(bracket),
    });
    rowsBySeason.set(key, rows);
  }

  const byLabel = (a: ArchiveRow, b: ArchiveRow) =>
    a.label.localeCompare(b.label, undefined, { numeric: true });
  const groups: ArchiveGroup[] = [...rowsBySeason.keys()]
    .flatMap((id) => (id ? [seasonById.get(id) as ArchiveSeason] : []))
    .sort((a, b) => startTime(b) - startTime(a) || a.name.localeCompare(b.name))
    .map((season) => ({
      seasonId: season.id,
      seasonName: season.name,
      rows: (rowsBySeason.get(season.id) ?? []).sort(byLabel),
    }));
  const unknown = rowsBySeason.get(null);
  if (unknown)
    groups.push({ seasonId: null, seasonName: UNKNOWN_SEASON, rows: unknown.sort(byLabel) });
  return groups;
};
