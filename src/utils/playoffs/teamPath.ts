import { BRACKET_FORMATS, BRACKET_STATES } from '@/constants/brackets';

import {
  HALF_ORDER,
  isIn,
  isUnneededFinal,
  roundName,
  type RunBracket,
  type RunMatch,
} from './playoffRun';

/** The part of a bracket match that a path reads. */
export interface PathMatch extends RunMatch {
  id: string;
  position: number;
  team1Score: number | null;
  team2Score: number | null;
}

export interface PathBracket extends RunBracket {
  matches: readonly PathMatch[];
}

/** One match of a team, as that team would tell it. */
export interface PathStep {
  id: string;
  round: string;
  /** Null while the other place is not filled. */
  opponent: { name: string; logoUrl: string | null } | null;
  /** Null while the match is still to play. */
  isWon: boolean | null;
  /**
   * "2–1" with the team's own games first. Null when no score is stored, or when it
   * disagrees with the stored winner: "Won 1–2" is no result (src/utils/matchResult.ts).
   */
  score: string | null;
}

export interface TeamPath {
  teamId: string;
  teamName: string;
  logoUrl: string | null;
  steps: PathStep[];
}

const inOrder = (a: PathMatch, b: PathMatch) =>
  HALF_ORDER.indexOf(a.matchType) - HALF_ORDER.indexOf(b.matchType) ||
  a.round - b.round ||
  a.position - b.position;

/**
 * The matches in the order they are played. Some old brackets keep both finals of
 * a double elimination in one round: the second gets the round that it is.
 */
const inPlayOrder = ({ format, matches }: PathBracket): PathMatch[] => {
  const ordered = [...matches].sort(inOrder);
  if (format === BRACKET_FORMATS.SINGLE) return ordered;
  const finals = ordered.filter((match) => match.matchType === 'finals');
  return ordered.map((match) =>
    match.matchType === 'finals' ? { ...match, round: finals.indexOf(match) + 1 } : match
  );
};

/** The two sides of a match, the team's own side first. */
const sidesOf = (match: PathMatch, teamId: string) => {
  const one = { name: match.team1Name, logoUrl: match.team1Logo, games: match.team1Score };
  const two = { name: match.team2Name, logoUrl: match.team2Logo, games: match.team2Score };
  return match.team1Id === teamId ? { own: one, other: two } : { own: two, other: one };
};

/**
 * The matches of one team in a bracket, in the order it played them, or null
 * when the team is not in it. A bye is no match, and neither is a second final
 * that nobody needed to play.
 */
export const readTeamPath = (
  bracket: PathBracket | null | undefined,
  teamId: string | null
): TeamPath | null => {
  if (!bracket || !teamId) return null;
  const isOver = bracket.state === BRACKET_STATES.COMPLETED;
  const ordered = inPlayOrder(bracket);

  /** Null for a match that this team did not play and will not play. */
  const readStep = (match: PathMatch): PathStep | null => {
    const { own, other } = sidesOf(match, teamId);
    const hasScore = own.games !== null && other.games !== null;
    const isBye = match.winnerId === teamId && !other.name && !hasScore;
    if (isBye || isUnneededFinal(match, ordered)) return null;

    let isWon = match.winnerId ? match.winnerId === teamId : null;
    if (isWon === null && isOver) {
      // The winner has no team row any more, so only the games name it.
      if (!hasScore || own.games === other.games) return null;
      isWon = Number(own.games) > Number(other.games);
    }
    const agrees =
      isWon !== null &&
      hasScore &&
      own.games !== other.games &&
      Number(own.games) > Number(other.games) === isWon;
    const isKnown = Boolean(other.name) || isWon !== null;
    return {
      id: match.id,
      round: roundName(match, { ...bracket, matches: ordered }),
      opponent: isKnown
        ? { name: other.name ?? 'Unknown team', logoUrl: other.logoUrl ?? null }
        : null,
      isWon,
      score: agrees ? `${own.games}–${other.games}` : null,
    };
  };

  const mine = ordered.filter((match) => isIn(match, teamId));
  const steps = mine.map(readStep).filter((step) => step !== null);
  const own = mine.map((match) => sidesOf(match, teamId).own).find(({ name }) => name);
  if (!own?.name || steps.length === 0) return null;
  return { teamId, teamName: own.name, logoUrl: own.logoUrl ?? null, steps };
};

const isSingle = ({ format }: PathBracket): boolean => format === BRACKET_FORMATS.SINGLE;
const lossesOf = (path: TeamPath): number =>
  path.steps.filter((step) => step.isWon === false).length;
/** A team can lose one match in a double elimination and still win it. */
const lostTooMany = (bracket: PathBracket, path: TeamPath): boolean =>
  lossesOf(path) > (isSingle(bracket) ? 0 : 1);

/** The finals that were needed. In a single elimination every match, up to the final. */
const finalsOf = (bracket: PathBracket): PathMatch[] => {
  const ordered = inPlayOrder(bracket);
  return ordered.filter((match) =>
    isSingle(bracket)
      ? match.matchType === 'winners'
      : match.matchType === 'finals' && !isUnneededFinal(match, ordered)
  );
};

/**
 * The path of the champion, or null when the bracket does not prove its stored
 * champion. The proof: the bracket is over, the last final that was needed was
 * played against another team, and the stored champion won it. A team that
 * lost a match it could not lose (two in a double elimination) won no title.
 * Two matches in the last round of a single elimination are semi-finals: that
 * draw holds no final.
 */
export const readChampionPath = (bracket: PathBracket | null | undefined): TeamPath | null => {
  if (bracket?.state !== BRACKET_STATES.COMPLETED) return null;
  const path = readTeamPath(bracket, bracket.champion ?? null);
  if (!path) return null;

  const finals = finalsOf(bracket);
  const final = finals.at(-1);
  if (isSingle(bracket) && finals.at(-2)?.round === final?.round) return null;
  // A bye is no step, so a final without a second team is never the last step.
  const wonFinal = final?.winnerId === path.teamId && path.steps.at(-1)?.id === final.id;
  return wonFinal && !lostTooMany(bracket, path) ? path : null;
};

/**
 * True when a finished bracket has no champion that anybody can name: none is stored,
 * or its own matches deny the stored one. An old draw with no result for its final denies
 * nothing (Competitive Fall 2025), so the stored champion stands there as before.
 */
export const isResultInReview = (bracket: PathBracket | null | undefined): boolean => {
  if (bracket?.state !== BRACKET_STATES.COMPLETED) return false;
  if (!bracket.champion) return true;
  const path = readTeamPath(bracket, bracket.champion);
  if (path && lostTooMany(bracket, path)) return true;
  // In a single elimination the champion's own loss says it: the last match that is
  // stored can be a semi-final there.
  if (isSingle(bracket)) return false;
  const finals = finalsOf(bracket);
  const last = finals.at(-1)?.winnerId;
  // One final is stored and the one that it made necessary is not: still open.
  return last ? last !== bracket.champion : finals.some(({ winnerId }) => winnerId);
};
