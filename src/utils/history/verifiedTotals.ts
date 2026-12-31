/**
 * What the league's own results say about a stored season record. A result that
 * was corrected after its season closed leaves the old wins, losses and Power
 * Score, and every "most" and "highest" would repeat them. The stored record
 * itself is never changed here.
 */
import { isDecided } from './isDecided';
import type {
  RecordBookSource,
  RecordPlayoffMatch,
  RecordRegularMatch,
  RecordSeasonStat,
} from './recordBook';

type TeamSeason = Pick<RecordSeasonStat, 'teamId' | 'seasonId'>;

export interface CheckedTotals {
  /** The team's record. Null while the results prove it wrong and do not give the right one. */
  record: { wins: number; losses: number } | null;
  /** The games of a record that was counted again, when every match has them. Else null. */
  games: { wins: number; losses: number } | null;
  /** A result changed after the record was made, so its Power Score is old too. */
  isStale: boolean;
  /** The team won at least and at most this many. Both are `record.wins` when it is known. */
  fewestWins: number;
  mostWins: number;
  /** The same for its losses. */
  fewestLosses: number;
  mostLosses: number;
  /**
   * Corrections of this team that its wins do not show: as many turned to a win as to a
   * loss, or the same winner with other games (2–1 to 2–0). They still move its Power Score.
   */
  offsets: number;
}
/** `gamesMoved`: how far the games are off, beyond what the changed wins explain. */
type TeamCheck = Omit<CheckedTotals, 'offsets'> & { gamesMoved: number };

/** The results alone, without the season records. */
export type SeasonResults = Pick<
  RecordBookSource,
  'brackets' | 'regularMatches' | 'playoffMatches'
>;

/** The figures of a season record that the results can deny. */
type StoredTotals = Pick<RecordSeasonStat, 'matchWins' | 'matchLosses' | 'gameWins' | 'gameLosses'>;

const keyOf = ({ teamId, seasonId }: TeamSeason): string => `${teamId}|${seasonId}`;

/** What the results of one team in one season add up to. */
export interface Count {
  wins: number;
  losses: number;
  /** Matches with a score and no winner. A record counts none of them. */
  ties: number;
  gamesWon: number;
  gamesLost: number;
  /** Matches whose games are not stored. */
  gaps: number;
}
export const NO_RESULTS: Count = {
  wins: 0,
  losses: 0,
  ties: 0,
  gamesWon: 0,
  gamesLost: 0,
  gaps: 0,
};
/** A best-of-three winner takes two games: a match turned round moves no more than that. */
export const GAMES_TO_WIN = 2;

const isLevelMatch = (match: RecordRegularMatch | RecordPlayoffMatch): boolean =>
  match.winnerId === null && 'isLevel' in match && match.isLevel === true;

/** Every match with a result, once, with the season it counts in. */
const countedMatches = (source: SeasonResults) => {
  const bracketSeason = new Map(source.brackets.map(({ id, seasonId }) => [id, seasonId]));
  const matches = new Map(
    [
      ...source.regularMatches,
      ...source.playoffMatches.map((match) => ({
        ...match,
        seasonId: bracketSeason.get(match.bracketId ?? '') ?? null,
      })),
    ].map((match) => [match.id, match])
  );
  return [...matches.values()].flatMap((match) => {
    const isTie = isLevelMatch(match);
    const { seasonId } = match;
    return seasonId && (isTie || isDecided(match)) ? [{ ...match, seasonId, isTie }] : [];
  });
};
type CountedMatch = ReturnType<typeof countedMatches>[number];

/** Each team's wins, losses and ties in each season, from the results. */
const countResults = (matches: readonly CountedMatch[]) => {
  const counts = new Map<string, Count>();
  for (const match of matches) {
    const { seasonId, isTie } = match;
    for (const [side, teamId] of [match.team1Id, match.team2Id].entries()) {
      if (!teamId) continue;
      const key = keyOf({ teamId, seasonId });
      const count = counts.get(key) ?? { ...NO_RESULTS };
      if (isTie) count.ties += 1;
      else count[match.winnerId === teamId ? 'wins' : 'losses'] += 1;
      if (match.games) {
        count.gamesWon += match.games[side];
        count.gamesLost += match.games[1 - side];
      } else count.gaps += 1;
      counts.set(key, count);
    }
  }
  return counts;
};

/** The teams whose playoff results a newer read already changed: each team and who it met there. */
const findOldResults = (source: RecordBookSource, doubted: readonly TeamSeason[]) => {
  const old = new Set(doubted.map(keyOf));
  for (const { teamId, seasonId } of doubted) {
    const brackets = new Set(
      source.brackets.filter((bracket) => bracket.seasonId === seasonId).map(({ id }) => id)
    );
    for (const { bracketId, team1Id, team2Id } of source.playoffMatches) {
      if (!brackets.has(bracketId ?? '')) continue;
      if (team1Id === teamId && team2Id) old.add(keyOf({ teamId: team2Id, seasonId }));
      if (team2Id === teamId && team1Id) old.add(keyOf({ teamId: team1Id, seasonId }));
    }
  }
  return old;
};

/** The record is right as it is stored. */
const asStored = ({ matchWins, matchLosses }: StoredTotals): TeamCheck => ({
  record: { wins: matchWins, losses: matchLosses },
  games: null,
  isStale: false,
  fewestWins: matchWins,
  mostWins: matchWins,
  fewestLosses: matchLosses,
  mostLosses: matchLosses,
  gamesMoved: 0,
});

/** Every match of the record is there: the results say what it is. */
const counted = (row: StoredTotals, count: Count): TeamCheck => {
  const { wins, losses, gamesWon, gamesLost } = count;
  const games = count.gaps === 0 ? { wins: gamesWon, losses: gamesLost } : null;
  const moved = games
    ? Math.max(Math.abs(gamesWon - row.gameWins), Math.abs(gamesLost - row.gameLosses))
    : 0;
  if (wins === row.matchWins && moved === 0) return asStored(row);
  return {
    record: { wins, losses },
    games,
    isStale: true,
    fewestWins: wins,
    mostWins: wins,
    fewestLosses: losses,
    mostLosses: losses,
    gamesMoved: Math.max(0, moved - Math.abs(wins - row.matchWins) * GAMES_TO_WIN),
  };
};

/** @param wins the fewest and the most wins that the record can have, and the same for `losses` */
const unknown = (wins: [number, number], losses: [number, number]): TeamCheck => ({
  record: null,
  games: null,
  isStale: true,
  fewestWins: wins[0],
  mostWins: wins[1],
  fewestLosses: losses[0],
  mostLosses: losses[1],
  gamesMoved: 0,
});
const between = (one: number, two: number): [number, number] => [
  Math.min(one, two),
  Math.max(one, two),
];

/** By how many wins the results can differ from the record. */
const winsMoved = ({ matchWins }: StoredTotals, { fewestWins, mostWins }: TeamCheck): number =>
  Math.max(matchWins - fewestWins, mostWins - matchWins);

/**
 * The one decision about one team's record in a closed season, for every page and
 * the season card. As many results as the record counts: the results are right, and a
 * record they deny is counted again from them. Fewer results that fit the record prove
 * nothing, so it stays, unless ties can be the ones that lack: a win corrected to a tie
 * looks like that. Anything else proves it wrong and cannot replace it.
 */
export const decideTotals = (row: StoredTotals, count: Count = NO_RESULTS): TeamCheck => {
  const { matchWins, matchLosses } = row;
  const { wins, losses, ties } = count;
  const missing = matchWins + matchLosses - wins - losses;
  // A tie has games too, and a record can leave them out.
  if (missing === 0) return counted(row, ties > 0 ? { ...count, gaps: ties } : count);
  if (missing < 0) return unknown(between(wins, matchWins), between(losses, matchLosses));
  return missing > ties && wins <= matchWins && losses <= matchLosses
    ? asStored(row)
    : unknown([wins, wins + missing], [losses, losses + missing]);
};

/** The same decision for many teams at once, by season record. */
export const decideFrom = (results: SeasonResults) => {
  const counts = countResults(countedMatches(results));
  return (row: TeamSeason & StoredTotals): TeamCheck => decideTotals(row, counts.get(keyOf(row)));
};

interface CheckedRow {
  row: RecordSeasonStat;
  check: TeamCheck;
}

/**
 * The rows of one season, where one team's correction reaches a team whose results are
 * not all stored. Each win that a team loses is another team's gain. While the records
 * that changed do not add up to zero, the rest went to such a team: its own results
 * prove nothing, but its record can be off by the matches that it has with them.
 */
const spreadToGaps = (
  season: readonly CheckedRow[],
  counts: ReadonlyMap<string, Count>,
  matches: readonly CountedMatch[]
): readonly CheckedRow[] => {
  const low = season.reduce((sum, { row, check }) => sum + check.fewestWins - row.matchWins, 0);
  const high = season.reduce((sum, { row, check }) => sum + check.mostWins - row.matchWins, 0);
  if (low <= 0 && high >= 0) return season;

  const isGain = high < 0;
  // By how many wins each team went the way of the change.
  const moved = new Map(
    season
      .map(({ row, check }): [string, number] => [
        keyOf(row),
        isGain ? row.matchWins - check.fewestWins : check.mostWins - row.matchWins,
      ])
      .filter(([, by]) => by > 0)
  );
  return season.map(({ row, check }) => {
    const { matchWins, matchLosses } = row;
    const { wins, losses } = counts.get(keyOf(row)) ?? NO_RESULTS;
    if (check.isStale || wins + losses >= matchWins + matchLosses) return { row, check };
    // The matches with a changed team that went the way the change did. Not more than that
    // team changed. The sum of the season says less: changes the other way hide in it.
    const met = new Map<string, number>();
    for (const { seasonId, team1Id, team2Id, winnerId, isTie } of matches) {
      if (isTie || seasonId !== row.seasonId || !team1Id || !team2Id) continue;
      if (team1Id !== row.teamId && team2Id !== row.teamId) continue;
      const key = keyOf({ teamId: team1Id === row.teamId ? team2Id : team1Id, seasonId });
      if ((winnerId === row.teamId) !== isGain || !moved.has(key)) continue;
      met.set(key, (met.get(key) ?? 0) + 1);
    }
    const changed = [...met].reduce((sum, [key, n]) => sum + Math.min(n, moved.get(key) ?? 0), 0);
    const most = Math.min(changed, isGain ? matchLosses : matchWins);
    if (most === 0) return { row, check };
    return {
      row,
      check: isGain
        ? unknown([matchWins, matchWins + most], [matchLosses - most, matchLosses])
        : unknown([matchWins - most, matchWins], [matchLosses, matchLosses + most]),
    };
  });
};

/**
 * Checks the rows of closed seasons (decideTotals), with what the other rows of the
 * season say about them.
 *
 * @param doubted titles that a newer read of the results denies: this source is older
 */
export const checkTotals = (source: RecordBookSource, doubted: readonly TeamSeason[] = []) => {
  const matches = countedMatches(source);
  const counts = countResults(matches);
  const old = findOldResults(source, doubted);
  const denied = new Set(doubted.map(keyOf));
  const checkTeam = (row: RecordSeasonStat): TeamCheck => {
    const { matchWins, matchLosses } = row;
    const key = keyOf(row);
    if (!old.has(key)) return decideTotals(row, counts.get(key));
    // The team that lost the title can only have one win less.
    const more = denied.has(key) ? 0 : 1;
    return unknown(
      [Math.max(0, matchWins - 1), matchWins + more],
      [Math.max(0, matchLosses - more), matchLosses + 1]
    );
  };

  const seasons = new Map<string, CheckedRow[]>();
  for (const row of source.seasonStats) {
    const season = seasons.get(row.seasonId) ?? [];
    seasons.set(row.seasonId, season);
    season.push({ row, check: checkTeam(row) });
  }
  const checks = new Map<string, TeamCheck>();
  const movedInSeason = new Map<string, number>();
  for (const [seasonId, season] of seasons) {
    const rows = spreadToGaps(season, counts, matches);
    for (const { row, check } of rows) checks.set(keyOf(row), check);
    movedInSeason.set(
      seasonId,
      rows.reduce((sum, { row, check }) => sum + winsMoved(row, check), 0)
    );
  }
  return (row: RecordSeasonStat): CheckedTotals => {
    const check = checks.get(keyOf(row)) ?? checkTeam(row);
    const { gamesMoved, ...totals } = check;
    // Every corrected match moves an opponent's wins too. What this team's own wins do
    // not explain can be pairs that cancel out.
    const own = winsMoved(row, check);
    const others = (movedInSeason.get(row.seasonId) ?? own) - own;
    return { ...totals, offsets: Math.max(0, Math.floor((others - own) / 2), gamesMoved) };
  };
};

/**
 * How low and how high a season's Power Score can be on the 0-1 scale. A score
 * whose results changed cannot be worked out again here. One match is at most this
 * share of it, because an opponent's weight is at most three times another's.
 */
export const scoreRange = (
  {
    powerScore,
    matchWins,
    matchLosses,
  }: Pick<RecordSeasonStat, 'powerScore' | 'matchWins' | 'matchLosses'>,
  { isStale, fewestWins, mostWins, offsets }: CheckedTotals
): { low: number; high: number } => {
  const score = powerScore ?? 0;
  if (!isStale) return { low: score, high: score };
  const share = 3 / (matchWins + matchLosses + 2);
  return {
    low: score - (Math.max(0, matchWins - fewestWins) + offsets) * share,
    high: score + (Math.max(0, mostWins - matchWins) + offsets) * share,
  };
};
