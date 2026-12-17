import { isMatchCompleted, type MatchStatusInput } from '@/utils/matchStatus';

/**
 * How a finished match reads on screen. Display only: nothing here changes a
 * stored result, a standing or a score.
 *
 * Rules (docs/agents/LEAGUE_CONTEXT.md):
 * - The winner comes from `winnerId` only, never from the game counts. An
 *   admin can record a result without game counts.
 * - A match marked completed with no winner is a tie.
 * - Game counts show only when both are numbers and they agree with the
 *   recorded result: the winner has strictly more, or a tie is level. Other
 *   counts (missing, 0–0 under a winner, or the wrong way round) are hidden,
 *   and the result reads "FINAL" instead.
 */
export interface MatchResultInput extends MatchStatusInput {
  team1Id?: string | null;
  team2Id?: string | null;
  winnerId?: string | null;
  team1_game_wins?: number | null;
  team2_game_wins?: number | null;
}

export type MatchOutcome = 'W' | 'L' | 'T';

export interface MatchResult {
  /** The side that won, from `winnerId`. Null on a tie. */
  winnerSide: 'team1' | 'team2' | null;
  isTie: boolean;
  /** Game wins, only when they agree with the recorded result. */
  games: { team1: number; team2: number } | null;
}

export interface TeamMatchResult {
  outcome: MatchOutcome;
  /** Game wins from this team's side, only when they agree with the result. */
  games: { mine: number; theirs: number } | null;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** The result of a finished match. Null when the match is not finished. */
export const readMatchResult = (match: MatchResultInput): MatchResult | null => {
  if (!isMatchCompleted(match)) return null;

  const isTie = !match.winnerId;
  let winnerSide: MatchResult['winnerSide'] = null;
  if (match.winnerId && match.winnerId === match.team1Id) winnerSide = 'team1';
  else if (match.winnerId && match.winnerId === match.team2Id) winnerSide = 'team2';

  const t1 = match.team1_game_wins;
  const t2 = match.team2_game_wins;
  let games: MatchResult['games'] = null;
  if (isCount(t1) && isCount(t2)) {
    const agrees =
      (isTie && t1 === t2) ||
      (winnerSide === 'team1' && t1 > t2) ||
      (winnerSide === 'team2' && t2 > t1);
    if (agrees) games = { team1: t1, team2: t2 };
  }

  return { winnerSide, isTie, games };
};

/** The result from one team's side. Null when the match is not finished. */
export const readTeamMatchResult = (
  match: MatchResultInput,
  teamId: string
): TeamMatchResult | null => {
  const result = readMatchResult(match);
  if (!result) return null;

  let outcome: MatchOutcome = 'T';
  if (!result.isTie) outcome = match.winnerId === teamId ? 'W' : 'L';

  const isTeam1 = match.team1Id === teamId;
  const games = result.games
    ? {
        mine: isTeam1 ? result.games.team1 : result.games.team2,
        theirs: isTeam1 ? result.games.team2 : result.games.team1,
      }
    : null;

  return { outcome, games };
};

const SPOKEN_OUTCOME: Record<MatchOutcome, string> = { W: 'Win', L: 'Loss', T: 'Tie' };

/**
 * Printed and spoken text for a team's result.
 * "W 2–1" / "Win, 2 to 1", or "W · FINAL" / "Win, final, game score not
 * recorded" when the game counts are hidden. `score` is the part after the
 * letter ("2–1" or "FINAL"), for places that print the letter on its own.
 */
export const formatTeamMatchResult = (
  result: TeamMatchResult
): { printed: string; score: string; spoken: string } => {
  const word = SPOKEN_OUTCOME[result.outcome];
  if (result.games) {
    const { mine, theirs } = result.games;
    return {
      printed: `${result.outcome} ${mine}–${theirs}`,
      score: `${mine}–${theirs}`,
      spoken: `${word}, ${mine} to ${theirs}`,
    };
  }
  return {
    printed: `${result.outcome} · FINAL`,
    score: 'FINAL',
    spoken: `${word}, final, game score not recorded`,
  };
};
