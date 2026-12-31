/**
 * Which stored titles the league's own results still hold. A final that was
 * corrected after its season closed leaves the old champion's flag, and every
 * headline that counts titles would repeat it. The stored record itself is never
 * changed here, and nobody else is named champion in its place.
 */
import { BRACKET_FORMATS } from '@/constants/brackets';
import type { CardMatch } from '@/types/seasonCard';
import { bracketDenies, sortMatches } from '@/utils/seasonCard/trustBracket';

import type { RecordBookSource, RecordSeasonStat } from './recordBook';

interface Sides {
  id: string;
  team1Id: string | null;
  team2Id: string | null;
  winnerId: string | null;
}

const isPlayedBy = (teamId: string) => (match: Sides) =>
  match.team1Id === teamId || match.team2Id === teamId;

const fromSide = (
  teamId: string,
  match: Sides,
  rest: Pick<CardMatch, 'seasonId' | 'date' | 'playoff'>
): CardMatch => {
  const lost = match.winnerId === null ? 'T' : 'L';
  return {
    id: match.id,
    opponentId: match.team1Id === teamId ? match.team2Id : match.team1Id,
    result: match.winnerId === teamId ? 'W' : lost,
    games: null,
    ...rest,
  };
};

/** One team's season, in order, as its season card reads it. */
const seasonOf = (source: RecordBookSource, { teamId, seasonId }: RecordSeasonStat) => {
  const brackets = new Map(source.brackets.map((bracket) => [bracket.id, bracket]));
  const regular = source.regularMatches
    .filter((match) => match.seasonId === seasonId)
    .filter(isPlayedBy(teamId))
    .map((match) => fromSide(teamId, match, { seasonId, date: match.date, playoff: null }));
  const playoffs = source.playoffMatches
    .filter(isPlayedBy(teamId))
    .filter((match) => match.winnerId !== null)
    .flatMap((match) => {
      const bracket = brackets.get(match.bracketId ?? '');
      if (bracket?.seasonId !== seasonId) return [];
      const playoff = {
        group: match.matchType,
        round: match.round,
        position: match.position ?? 0,
        // In single elimination that half of the bracket is the third-place match.
        isFinal: match.matchType === 'finals' && bracket.format === BRACKET_FORMATS.DOUBLE,
        bracketId: match.bracketId,
      };
      return [fromSide(teamId, match, { seasonId, date: null, playoff })];
    })
    // A bye is no match.
    .filter((match) => match.opponentId !== null);
  return sortMatches([...regular, ...playoffs]);
};

/** A title, a second place or no place at all, that the team's own results deny. */
export interface DeniedPlace {
  row: RecordSeasonStat;
  /** The team that beat this one in the last final, so the title can be its own now. */
  winnerId: string | null;
}

/**
 * The stored finish of one row in a closed season, when its results deny it: a champion
 * that lost its last final, or another team that won it. Else null. One rule with the
 * season card and History (bracketDenies).
 */
export const findDeniedPlace = (
  source: RecordBookSource,
  row: RecordSeasonStat
): DeniedPlace | null => {
  const mine = seasonOf(source, row);
  const place = {
    isChampion: row.champion,
    isRunnerUp: row.runnerUp === true,
    playoffRank: row.playoffRank ?? null,
  };
  if (!bracketDenies({ ...row, ...place }, mine)) return null;
  const lastFinal = mine.filter((match) => match.playoff?.isFinal).at(-1);
  return { row, winnerId: lastFinal?.result === 'L' ? lastFinal.opponentId : null };
};

/**
 * Every season row, with the champion flag only where the results do not deny
 * it, and the rows that lost it here. A season that still runs is left as
 * stored, and so is one whose results are not all there: a gap is no proof.
 *
 * @param alsoDoubted titles that a newer read already denied
 */
export const verifiedStats = (
  source: RecordBookSource,
  alsoDoubted: readonly Pick<RecordSeasonStat, 'teamId' | 'seasonId'>[] = []
): { stats: RecordSeasonStat[]; doubted: RecordSeasonStat[] } => {
  const closed = new Set(
    source.seasons
      .filter((season) => !season.isActive && !season.playoffsActive)
      .map((season) => season.id)
  );
  const doubted = source.seasonStats.filter(
    (row) =>
      row.champion &&
      closed.has(row.seasonId) &&
      (alsoDoubted.some((old) => old.teamId === row.teamId && old.seasonId === row.seasonId) ||
        findDeniedPlace(source, row) !== null)
  );
  const isDoubted = new Set(doubted);
  const stats = source.seasonStats.map((row) =>
    isDoubted.has(row) ? { ...row, champion: false } : row
  );
  return { stats, doubted };
};
