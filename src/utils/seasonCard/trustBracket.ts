/**
 * Which stored titles and places a season card may trust: the season record and
 * the team's own bracket results can disagree. Its own file, because the team
 * page reads one answer from it and loads the card itself only on a card link.
 */
import type { CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';
import { type Count, decideTotals, NO_RESULTS } from '@/utils/history/verifiedTotals';
import { playoffGroup } from '@/utils/playoffs/playoffGroup';
import { lastSeasonFinish } from '@/utils/teamDetailsUtils/lastSeason';

const timeOf = (match: CardMatch): number => (match.date ? Date.parse(match.date) : 0);

/** The order the matches were played in, as far as it is stored. */
const inOrder = (a: CardMatch, b: CardMatch): number => {
  if (!a.playoff || !b.playoff) {
    return Number(a.playoff !== null) - Number(b.playoff !== null) || timeOf(a) - timeOf(b);
  }
  return (
    playoffGroup(a.playoff.group) - playoffGroup(b.playoff.group) ||
    (a.playoff.round ?? 0) - (b.playoff.round ?? 0) ||
    a.playoff.position - b.playoff.position
  );
};

/** The matches of one team in the order they were played. */
export const sortMatches = (matches: readonly CardMatch[]): CardMatch[] =>
  [...matches].sort(inOrder);

/** The team's matches of one season, in the order they were played. */
export const seasonMatches = (source: SeasonCardSource, seasonId: string): CardMatch[] =>
  sortMatches(source.matches.filter((match) => match.seasonId === seasonId));

export const recordOf = (matches: readonly CardMatch[]) => ({
  wins: matches.filter((match) => match.result === 'W').length,
  losses: matches.filter((match) => match.result === 'L').length,
});

/** The team's matches of one season as the Record Book counts them (countResults). */
const countMatches = (mine: readonly CardMatch[]): Count => {
  const count = { ...NO_RESULTS };
  for (const { result, games, deniedGames } of mine) {
    if (result === 'W') count.wins += 1;
    else if (result === 'L') count.losses += 1;
    // No winner and no level score: the score is lost, and it is no tie.
    else if (games) count.ties += 1;
    else continue;
    const stored = games ?? deniedGames;
    count.gamesWon += stored?.[0] ?? 0;
    count.gamesLost += stored?.[1] ?? 0;
    if (!stored) count.gaps += 1;
  }
  return count;
};

/**
 * One closed season's record, checked against the team's own results with the same
 * decision as History and Insights (decideTotals). `mine` holds that season's matches.
 */
const checkRecord = (season: CardSeason, mine: readonly CardMatch[]) => {
  const { gameWins, gameLosses } = season;
  const count = countMatches(mine);
  const totals = { matchWins: season.matchWins, matchLosses: season.matchLosses };
  return gameWins === undefined || gameLosses === undefined
    ? decideTotals({ ...totals, gameWins: 0, gameLosses: 0 }, { ...count, gaps: mine.length })
    : decideTotals({ ...totals, gameWins, gameLosses }, count);
};

/** What the results say about the record of a season that they deny. */
export interface CorrectedSeason {
  seasonId: string;
  /** The record counted again, or null when the results do not give the right one. */
  record: { wins: number; losses: number } | null;
}

/**
 * Any closed season of the team whose stored record is older than its results, or
 * null: then its Power Score is old too. The figures of the team page read it.
 */
export const correctedSeason = (
  source: SeasonCardSource,
  seasonId: string
): CorrectedSeason | null => {
  const season = source.seasons.find(({ id }) => id === seasonId);
  if (!season?.isOver) return null;
  const { isStale, record } = checkRecord(season, seasonMatches(source, seasonId));
  return isStale ? { seasonId, record } : null;
};

/** Out of one double-elimination bracket: two losses, each in a match of its own. */
const lostTwice = (mine: readonly CardMatch[]): boolean => {
  const brackets = new Set(
    mine.flatMap(({ playoff }) => (playoff?.isFinal && playoff.bracketId) || [])
  );
  return [...brackets].some((id) => {
    const lost = mine.flatMap(({ playoff, result }) =>
      playoff?.bracketId === id && result === 'L'
        ? `${playoff.group} ${playoff.round} ${playoff.position}`
        : []
    );
    return new Set(lost).size > 1;
  });
};

const lastFinalOf = (mine: readonly CardMatch[]): CardMatch | undefined =>
  mine.filter((match) => match.playoff?.isFinal).at(-1);

/** What the season record says of one team, as far as its bracket can deny it. */
type StoredFinish = Pick<
  CardSeason,
  'isChampion' | 'isRunnerUp' | 'playoffRank' | 'matchWins' | 'matchLosses'
>;

/**
 * True when the team's own results deny its stored place. `mine` is the team's
 * season in order (sortMatches). A result that is missing denies nothing: with
 * fewer or more rows than the totals count, the last final may be another match,
 * and only a second loss in one bracket proves anything. The one rule for the
 * season card, the team page, History, Home and the offseason edition.
 */
export const bracketDenies = (season: StoredFinish, mine: readonly CardMatch[]): boolean => {
  const lastFinal = lastFinalOf(mine);
  const { wins, losses } = recordOf(mine);
  const isChampion = lastSeasonFinish(season) === 'Champion';
  // As many results as the totals count: one was corrected.
  const hasEveryRow = wins + losses === season.matchWins + season.matchLosses;
  if (!hasEveryRow) return isChampion && lostTwice(mine);
  return lastFinal?.result === (isChampion ? 'L' : 'W');
};

/**
 * The stored titles and place, without the ones the bracket denies: a final
 * corrected after the season closed leaves the old champion's flag. When a season
 * record and its bracket disagree, the bracket is right (docs/agents/LEAGUE_CONTEXT.md).
 * The loser of the last final is second. A winner of it that is not stored as
 * champion gets no place: the card claims no title that the record does not hold.
 *
 * The stored totals can be as old as the flag. Then the card names no place at all
 * until they agree. Its record is counted again from the results when every match is
 * there; `hasRecord` is false when they deny it and do not give the right one.
 */
export const trustBracket = (
  source: SeasonCardSource,
  season: CardSeason,
  mine: readonly CardMatch[]
) => {
  const lastFinal = lastFinalOf(mine);
  const champions = { ...source.champions };
  if (lastFinal?.result === 'W' && lastFinal.opponentId) delete champions[lastFinal.opponentId];
  const { wins, losses } = recordOf(mine);
  const isAgreed = wins === season.matchWins && losses === season.matchLosses;
  const { record } = checkRecord(season, mine);
  const lostIt = lastFinal?.result === 'L';
  const isDenied = bracketDenies(season, mine);
  const isSecond = isAgreed && lostIt;
  const place = { isChampion: false, isRunnerUp: isSecond, playoffRank: isSecond ? 2 : null };
  return {
    source: { ...source, champions },
    season: {
      ...season,
      ...(record && { matchWins: record.wins, matchLosses: record.losses }),
      ...(isDenied && place),
    },
    hasRecord: record !== null,
    addsUp: wins === record?.wins && losses === record.losses,
    isDenied,
    isDisputed: isDenied && !isAgreed,
  };
};

/**
 * The card's season when the bracket denies the team's stored place in it, or
 * null. The rest of the page must not tell that place lower down.
 */
export const deniedSeasonOf = (source: SeasonCardSource): string | null => {
  const { season } = source;
  if (!season?.isOver) return null;
  return bracketDenies(season, seasonMatches(source, season.id)) ? season.id : null;
};

/** The same for every closed season of the team: its titles of other years stand on the page too. */
export const deniedSeasonsOf = (source: SeasonCardSource): ReadonlySet<string> =>
  new Set(
    source.seasons
      .filter((season) => season.isOver && bracketDenies(season, seasonMatches(source, season.id)))
      .map((season) => season.id)
  );
