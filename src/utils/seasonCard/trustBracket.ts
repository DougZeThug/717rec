/**
 * Which stored titles and places a season card may trust: the season record and
 * the team's own bracket results can disagree. Its own file, because the team
 * page reads one answer from it and loads the card itself only on a card link.
 */
import type { CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';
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
 * The stored totals can be as old as the flag. Then the rows do not add up to
 * them, no row is shown, and the card names no place at all until they agree.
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
  const addsUp = wins === season.matchWins && losses === season.matchLosses;
  const lostIt = lastFinal?.result === 'L';
  const isDenied = bracketDenies(season, mine);
  const isSecond = addsUp && lostIt;
  const place = { isChampion: false, isRunnerUp: isSecond, playoffRank: isSecond ? 2 : null };
  return {
    source: { ...source, champions },
    season: isDenied ? { ...season, ...place } : season,
    addsUp,
    isDenied,
    isDisputed: isDenied && !addsUp,
  };
};

/**
 * The card's season when the bracket denies the team's stored place in it, or
 * null. The rest of the page must not tell that place lower down.
 */
export const deniedSeasonOf = (source: SeasonCardSource): string | null => {
  const { season } = source;
  if (!season?.isOver) return null;
  return trustBracket(source, season, seasonMatches(source, season.id)).isDenied ? season.id : null;
};
