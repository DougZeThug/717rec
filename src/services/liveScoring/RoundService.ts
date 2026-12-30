import type { Tables } from '@/integrations/supabase/types';
import {
  BusinessLogicError,
  DuplicateRoundError,
  StaleRoundError,
  ValidationError,
} from '@/types/errors';
import { validateBreakdown } from '@/utils/liveScoring/bagBreakdown';
import { isValidRoundScore } from '@/utils/liveScoring/scoring';
import type { BagBreakdown } from '@/utils/liveScoring/types';
import {
  readStaleUndo,
  type RoundIdentity,
  staleReason,
  type UndoTarget,
} from '@/utils/liveScoring/undoRound';
type MatchRoundRow = Tables<'match_rounds'>;
import { supabase } from '@/integrations/supabase/client';

import { handleLiveScoringError, ROUND_COLUMNS } from './LiveMatchService';

export interface InsertRoundInput {
  matchId: string;
  gameId: string;
  roundNumber: number;
  team1Score: number;
  team2Score: number;
  team1ThrowerId: string | null;
  team2ThrowerId: string | null;
  team1Bags: BagBreakdown | null;
  team2Bags: BagBreakdown | null;
  enteredByUserId: string;
}

/**
 * How long an undo waits for one answer. A few requests follow each other, so with
 * a bad signal the score buttons come back after some seconds, but they always do.
 * A delete that hangs is dropped instead of landing after a later round.
 */
const UNDO_LIMIT_MS = 5000;

const refuseStale = (target: UndoTarget, latest: RoundIdentity | null): void => {
  const stale = readStaleUndo(target, latest);
  if (stale) throw new StaleRoundError(staleReason(stale), stale.isGone);
};

export const RoundService = {
  insertRound: async (input: InsertRoundInput): Promise<MatchRoundRow> => {
    if (!isValidRoundScore(input.team1Score) || !isValidRoundScore(input.team2Score)) {
      throw new ValidationError('Round scores must be 0-12 (11 is not possible in cornhole)');
    }
    if (input.team1Bags && !validateBreakdown(input.team1Score, input.team1Bags)) {
      throw new ValidationError('Bag breakdown does not match the round score');
    }
    if (input.team2Bags && !validateBreakdown(input.team2Score, input.team2Bags)) {
      throw new ValidationError('Bag breakdown does not match the round score');
    }

    const { data, error } = await supabase
      .from('match_rounds')
      .insert({
        match_id: input.matchId,
        game_id: input.gameId,
        round_number: input.roundNumber,
        team1_score: input.team1Score,
        team2_score: input.team2Score,
        team1_thrower_id: input.team1ThrowerId,
        team2_thrower_id: input.team2ThrowerId,
        team1_bags_in: input.team1Bags?.bagsIn ?? null,
        team1_bags_on: input.team1Bags?.bagsOn ?? null,
        team1_bags_off: input.team1Bags?.bagsOff ?? null,
        team2_bags_in: input.team2Bags?.bagsIn ?? null,
        team2_bags_on: input.team2Bags?.bagsOn ?? null,
        team2_bags_off: input.team2Bags?.bagsOff ?? null,
        entered_by_user_id: input.enteredByUserId,
      })
      .select(ROUND_COLUMNS)
      .single();

    if (error) {
      // Unique (game_id, round_number): another scorer already saved this round.
      if (error.code === '23505') {
        throw new DuplicateRoundError(input.gameId, input.roundNumber);
      }
      handleLiveScoringError(error, 'Failed to save round');
    }
    if (!data) {
      throw new ValidationError('Round insert returned no data');
    }
    return data;
  },

  /**
   * Undo: removes the one round the scorer asked about, and no other.
   *
   * The round is read first and removed second. Row-level security limits an
   * ordinary scorer to the last round of a game that is still open, but lets an
   * admin delete any round, so for an admin only this read sees that another
   * phone has added one. The delete then names the row itself with its values:
   * a round that was removed and entered again has another id.
   *
   * @throws {StaleRoundError} When it is not the last round any more. Nothing
   *   was removed by this call.
   * @throws {DatabaseError} When a request failed and the round is still there.
   * @throws {BusinessLogicError} When nobody can say if it was removed.
   */
  undoRound: async (target: UndoTarget): Promise<void> => {
    const { gameId, gameNumber, round } = target;
    const { data: latest, error: readError } = await supabase
      .from('match_rounds')
      .select(
        'id, round_number, team1_score, team2_score, game:games!match_rounds_game_id_fkey(status)'
      )
      .eq('game_id', gameId)
      .order('round_number', { ascending: false })
      .limit(1)
      // A late answer is an old answer: the delete must follow a fresh read.
      .retry(false)
      .abortSignal(AbortSignal.timeout(UNDO_LIMIT_MS))
      .maybeSingle();
    if (readError) handleLiveScoringError(readError, 'Failed to check the round');
    refuseStale(target, latest);
    if (latest?.game && latest.game.status !== 'in_progress') {
      throw new StaleRoundError(`Game ${gameNumber} has ended. Nothing was removed.`, false);
    }

    const { data: removed, error } = await supabase
      .from('match_rounds')
      .delete()
      .eq('id', round.id)
      .eq('game_id', gameId)
      .eq('round_number', round.round_number)
      .eq('team1_score', round.team1_score)
      .eq('team2_score', round.team2_score)
      .select('id')
      .abortSignal(AbortSignal.timeout(UNDO_LIMIT_MS));
    if (!error && removed.length > 0) return;

    // No row, or no answer. Read the round again to tell the cases apart.
    const { data: now, error: checkError } = await supabase
      .from('match_rounds')
      .select('id, round_number, team1_score, team2_score')
      .eq('id', round.id)
      .abortSignal(AbortSignal.timeout(UNDO_LIMIT_MS))
      .maybeSingle();
    if (checkError) {
      throw new BusinessLogicError(
        'We could not confirm the undo. When the signal is back, check the round log before the next round.'
      );
    }
    // The answer to the delete was lost, and the round is gone: it worked.
    if (error && !now) return;
    if (error) handleLiveScoringError(error, 'Failed to undo round');
    refuseStale(target, now);
    // Still there, unchanged: row-level security blocked the delete.
    throw new StaleRoundError('You can no longer change this game. Nothing was removed.', false);
  },
};
