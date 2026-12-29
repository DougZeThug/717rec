import { BRACKET_FORMATS, BRACKET_STATES } from '@/constants/brackets';

import {
  HALF_ORDER,
  isIn,
  isUnneededFinal,
  roundName,
  type RunBracket,
  type RunMatch,
} from './playoffRun';
import { bracketRoundName } from './roundName';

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
  teamName: string;
  steps: PathStep[];
}

const inOrder = (a: PathMatch, b: PathMatch) =>
  HALF_ORDER.indexOf(a.matchType) - HALF_ORDER.indexOf(b.matchType) ||
  a.round - b.round ||
  a.position - b.position;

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
  const ordered = [...bracket.matches].sort(inOrder);
  // Some old brackets keep both finals in one round: their order tells them apart.
  const finals =
    bracket.format === BRACKET_FORMATS.SINGLE
      ? []
      : ordered.filter((match) => match.matchType === 'finals');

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
    const finalIndex = finals.indexOf(match);
    return {
      id: match.id,
      round:
        finalIndex < 0
          ? roundName(match, bracket)
          : bracketRoundName({
              groupType: 'final-group',
              roundNumber: finalIndex + 1,
              roundCount: finals.length,
            }),
      opponent: isKnown
        ? { name: other.name ?? 'Unknown team', logoUrl: other.logoUrl ?? null }
        : null,
      isWon,
      score: agrees ? `${own.games}–${other.games}` : null,
    };
  };

  const mine = ordered.filter((match) => isIn(match, teamId));
  const steps = mine.map(readStep).filter((step) => step !== null);
  const teamName = mine.map((match) => sidesOf(match, teamId).own.name).find(Boolean);
  return teamName && steps.length > 0 ? { teamName, steps } : null;
};
