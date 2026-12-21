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

interface ArchiveRow {
  bracketId: string;
  /** The bracket's public division ("Intermediate"), else its title. */
  label: string;
  /** The bracket's title, only when another row of its season has the same label. */
  detail?: string;
  status: BracketRowStatus;
  /** Null unless every check in championCheck passes. */
  champion: ArchiveChampion | null;
  /**
   * True: the season is over and archived, but the stored bracket cannot name
   * its champion (the bracket was never marked completed, or its stored winner
   * is missing or disagrees with the season's title). Left out otherwise.
   */
  recordIncomplete?: true;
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
  /** Set when the season was closed and archived: its results are history. */
  is_archived?: boolean | null;
}

/** A division row: its internal name and the public division players know. */
interface ArchiveDivision {
  name: string;
  display_division: string | null;
}

type ArchiveBracket = Pick<
  PlayoffBracket,
  'id' | 'name' | 'division' | 'state' | 'uses_brackets_manager' | 'seasonId' | 'wbChampion'
>;

export const UNKNOWN_SEASON = 'Season not recorded';

/**
 * Whether a bracket of an archived season fails to name its champion. Only a
 * season that is archived and not being played counts: a running, upcoming or
 * merely unfinished season keeps its own status. An old-format bracket has its
 * own row. A completed bracket is only judged once the title flags are read,
 * so a failed read never calls a good record incomplete.
 */
const isRecordIncomplete = (
  status: BracketRowStatus,
  champion: ArchiveChampion | null,
  season: ArchiveSeason | undefined,
  inPlay: boolean,
  flagsRead: boolean
): boolean => {
  if (!season?.is_archived || inPlay) return false;
  if (status === 'unfinished') return true;
  return status === 'final' && champion === null && flagsRead;
};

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
 * no known season last. One row per bracket, named by its public division
 * (the stored division name, such as "cuspers", is a weight tier players never
 * see). Two rows of one season with the same name also show their bracket
 * titles, so Intermediate 1 and 2 stay apart. Pure: the reads live in the hooks.
 */
export const groupArchive = (
  brackets: readonly ArchiveBracket[],
  seasons: readonly ArchiveSeason[],
  options: {
    inPlaySeasonIds: readonly string[];
    championFlags: readonly ChampionFlag[] | undefined;
    divisions: readonly ArchiveDivision[];
  }
): ArchiveGroup[] => {
  const seasonById = new Map(seasons.map((season) => [season.id, season]));
  const championOf = championCheck(options.championFlags);
  const publicDivision = new Map(
    options.divisions.map((division) => [division.name, division.display_division?.trim() ?? ''])
  );
  const titleOf = new Map(brackets.map((bracket) => [bracket.id, bracket.name ?? '']));
  const rowsBySeason = new Map<string | null, ArchiveRow[]>();

  for (const bracket of brackets) {
    const season = bracket.seasonId ? seasonById.get(bracket.seasonId) : undefined;
    const key = season?.id ?? null;
    const rows = rowsBySeason.get(key) ?? [];
    const inPlay = key !== null && options.inPlaySeasonIds.includes(key);
    const status = bracketRowStatus(bracket, inPlay);
    const champion = championOf(bracket);
    const flagsRead = options.championFlags !== undefined;
    rows.push({
      bracketId: bracket.id,
      label:
        (bracket.division && publicDivision.get(bracket.division)) || bracket.name || 'Bracket',
      status,
      champion,
      ...(isRecordIncomplete(status, champion, season, inPlay, flagsRead)
        ? { recordIncomplete: true as const }
        : {}),
    });
    rowsBySeason.set(key, rows);
  }

  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
  // By label, then by title, so rows with the same label keep one order.
  const byLabel = (a: ArchiveRow, b: ArchiveRow) =>
    byName(a.label, b.label) ||
    byName(titleOf.get(a.bracketId) ?? '', titleOf.get(b.bracketId) ?? '');
  const finish = (rows: ArchiveRow[]): ArchiveRow[] => {
    const perLabel = new Map<string, number>();
    for (const row of rows) perLabel.set(row.label, (perLabel.get(row.label) ?? 0) + 1);
    return rows.sort(byLabel).map((row) => {
      const title = titleOf.get(row.bracketId);
      const shared = (perLabel.get(row.label) ?? 0) > 1;
      return shared && title && title !== row.label ? { ...row, detail: title } : row;
    });
  };
  const groups: ArchiveGroup[] = [...rowsBySeason.keys()]
    .flatMap((id) => (id ? [seasonById.get(id) as ArchiveSeason] : []))
    .sort((a, b) => startTime(b) - startTime(a) || a.name.localeCompare(b.name))
    .map((season) => ({
      seasonId: season.id,
      seasonName: season.name,
      rows: finish(rowsBySeason.get(season.id) ?? []),
    }));
  const unknown = rowsBySeason.get(null);
  if (unknown) groups.push({ seasonId: null, seasonName: UNKNOWN_SEASON, rows: finish(unknown) });
  return groups;
};
