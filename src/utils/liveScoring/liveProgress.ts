import { GAMES_TO_WIN_MATCH } from './rules';

/** How far live scoring is with a match that has no official result yet. */
export interface LiveProgress {
  /** A side has won enough games. Only an admin's confirmation is missing. */
  isDecided: boolean;
  /** Games won, by team id. */
  gameWins: Readonly<Record<string, number>>;
}

/** The part of a stored live game that this needs. */
interface LiveGame {
  match_id: string | null;
  status: string | null;
  winner_team_id: string | null;
  /** The match's teams now. An admin can change one after games were played. */
  matches: { team1_id: string | null; team2_id: string | null } | null;
}

/**
 * Live progress by match id. A match with no game has no entry: nobody started
 * it. The rule for "decided" is the one finalize_live_match checks: only games
 * won by a team that is still in the match count.
 */
export const readLiveProgress = (games: readonly LiveGame[]): Map<string, LiveProgress> => {
  const winsByMatch = new Map<string, Record<string, number>>();
  for (const game of games) {
    if (!game.match_id) continue;
    const wins = winsByMatch.get(game.match_id) ?? {};
    const teamIds = [game.matches?.team1_id, game.matches?.team2_id];
    if (
      game.status === 'completed' &&
      game.winner_team_id &&
      teamIds.includes(game.winner_team_id)
    ) {
      wins[game.winner_team_id] = (wins[game.winner_team_id] ?? 0) + 1;
    }
    winsByMatch.set(game.match_id, wins);
  }
  return new Map(
    [...winsByMatch].map(([matchId, gameWins]) => [
      matchId,
      { gameWins, isDecided: Math.max(0, ...Object.values(gameWins)) >= GAMES_TO_WIN_MATCH },
    ])
  );
};

/**
 * "2–0", the first team's games first. It is NOT a final score, so show it only
 * to someone who may score the match, and always with its state: "In play", or
 * AWAITING_CONFIRMATION once a side has won. The same goes for `gameWins` on the
 * Schedule card.
 */
export const formatGameWins = (
  { gameWins }: LiveProgress,
  firstTeamId: string | null | undefined,
  secondTeamId: string | null | undefined
): string => `${gameWins[firstTeamId ?? ''] ?? 0}–${gameWins[secondTeamId ?? ''] ?? 0}`;

export const AWAITING_CONFIRMATION = 'Awaiting confirmation';
/** Stands in the place of the state until live scoring has answered for a match. */
export const CHECKING_SCORE = 'Checking score';
