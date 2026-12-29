/**
 * "Undo last round?" is about the one round the scorer saw when they asked.
 * Another phone can add, remove, re-enter or correct a round while the question
 * is open, so every step compares the stored round with that one, never with
 * "the last round" of the moment.
 */

/** What makes a stored round this round and not another one in its place. */
export interface RoundIdentity {
  id: string;
  round_number: number;
  team1_score: number;
  team2_score: number;
}

/** The round the scorer asked to undo, as the screen showed it then. */
export interface UndoTarget {
  gameId: string;
  gameNumber: number;
  round: RoundIdentity;
}

const OPTIMISTIC_PREFIX = 'optimistic-';

/** The row a saved round has on this screen until the league answers. */
export const optimisticRoundId = (gameId: string, roundNumber: number): string =>
  `${OPTIMISTIC_PREFIX}${gameId}-${roundNumber}`;

/** The league has stored the round. Only then does it have an id to undo by. */
export const isStoredRound = ({ id }: Pick<RoundIdentity, 'id'>): boolean =>
  !id.startsWith(OPTIMISTIC_PREFIX);

/** The newest round of one game, in any order of rows. */
export const latestRoundOf = <Row extends RoundIdentity & { game_id: string }>(
  rounds: readonly Row[],
  gameId: string
): Row | null =>
  rounds
    .filter((round) => round.game_id === gameId)
    .reduce<Row | null>(
      (latest, round) => (latest && latest.round_number > round.round_number ? latest : round),
      null
    );

export interface StaleUndo {
  /** What happened to the round meanwhile. */
  change: string;
  /** What this undo did: nothing, and never more than that. */
  result: string;
  /** The round is not there any more, so nothing may put it back on the screen. */
  isGone: boolean;
}

/** The whole explanation, for the scorer. */
export const staleReason = ({ change, result }: StaleUndo): string => `${change} ${result}`;

export const NOTHING_REMOVED = 'Nothing was removed.';

/** Why the round the scorer asked about is no longer the one to undo, or null. */
export const readStaleUndo = (
  { round }: Pick<UndoTarget, 'round'>,
  latest: RoundIdentity | null
): StaleUndo | null => {
  const name = `Round ${round.round_number}`;
  if (!latest || latest.round_number < round.round_number) {
    return {
      change: `${name} is already removed.`,
      result: 'Nothing else was removed.',
      isGone: true,
    };
  }
  if (latest.round_number > round.round_number) {
    return {
      change: `Round ${latest.round_number} was saved.`,
      result: NOTHING_REMOVED,
      isGone: false,
    };
  }
  if (latest.id !== round.id) {
    return { change: `${name} was entered again.`, result: NOTHING_REMOVED, isGone: true };
  }
  if (latest.team1_score !== round.team1_score || latest.team2_score !== round.team2_score) {
    return {
      change: `${name} was changed to ${latest.team1_score}–${latest.team2_score}.`,
      result: NOTHING_REMOVED,
      isGone: false,
    };
  }
  return null;
};
