import type { OpponentHistory } from '@/types/headToHead';

type HistoryMatch = OpponentHistory['matches'][number];

/** What one playoff match did, between the two teams of a match list. */
export type PlayoffStory =
  /** The first of two finals: its winner forced a second one. */
  | 'forced-reset'
  /** The second final, which decided the title. */
  | 'reset-title'
  /** The only final, won by the bracket's champion. */
  | 'title'
  /** The loser went to the losers' bracket, and met this team again there or in the final. */
  | 'dropped'
  /** Two finals, and the bracket does not say which one was last. */
  | 'unclear';

const readFinals = (finals: HistoryMatch[]): Array<[string, PlayoffStory]> => {
  const [last, first, ...others] = [...finals].sort(
    (a, b) => (b.playoff?.round ?? 0) - (a.playoff?.round ?? 0)
  );
  if (!last) return [];
  const championId = last.playoff?.championId;

  if (!first) {
    // One final never says a reset was played, and it is the title match only
    // when its winner is the stored champion.
    return championId && championId === last.winner_id ? [[last.id, 'title']] : [];
  }
  const isOrderKnown = others.length === 0 && first.playoff?.round !== last.playoff?.round;
  const isChampionKnown = !championId || championId === last.winner_id;
  if (!isOrderKnown || !isChampionKnown) return finals.map((final) => [final.id, 'unclear']);
  return [
    [first.id, 'forced-reset'],
    [last.id, 'reset-title'],
  ];
};

/**
 * What the finals (and the matches that led to them) did, by match id. A match
 * with no entry has nothing certain to say. Pass every match between the two
 * teams: a list that was cut short can miss the second final of a bracket.
 *
 * In a double elimination bracket the winner of the losers side must beat the
 * winner of the winners side twice, so two finals with the same score are two
 * real matches.
 */
export const readPlayoffStories = (matches: readonly HistoryMatch[]): Map<string, PlayoffStory> => {
  const brackets = new Map<string, HistoryMatch[]>();
  for (const match of matches) {
    const bracketId = match.playoff?.bracketId;
    if (!bracketId || !match.winner_id) continue;
    brackets.set(bracketId, [...(brackets.get(bracketId) ?? []), match]);
  }

  const stories = new Map<string, PlayoffStory>();
  for (const bracket of brackets.values()) {
    const ofType = (type: string) => bracket.filter((match) => match.playoff?.matchType === type);
    const finals = ofType('finals');
    for (const [id, story] of readFinals(finals)) stories.set(id, story);

    const winners = ofType('winners');
    if (winners.length === 1 && finals.length + ofType('losers').length > 0) {
      stories.set(winners[0].id, 'dropped');
    }
  }
  return stories;
};
