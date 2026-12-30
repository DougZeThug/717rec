import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { toast } from '@/hooks/useToast';
import type { Tables } from '@/integrations/supabase/types';
type MatchRoundRow = Tables<'match_rounds'>;
import type { LiveMatchBundle } from '@/services/liveScoring/LiveMatchService';
import { RoundService } from '@/services/liveScoring/RoundService';
import { DuplicateRoundError, StaleRoundError } from '@/types/errors';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { cancellationNet } from '@/utils/liveScoring/scoring';
import type { BagBreakdown } from '@/utils/liveScoring/types';
import {
  isStoredRound,
  latestRoundOf,
  optimisticRoundId,
  readStaleUndo,
  staleReason,
  type UndoTarget,
} from '@/utils/liveScoring/undoRound';

import { doneInTime } from './doneInTime';
import { liveScoringKeys } from './liveScoringKeys';

export interface SubmitRoundInput {
  gameId: string;
  roundNumber: number;
  team1Score: number;
  team2Score: number;
  team1ThrowerId: string | null;
  team2ThrowerId: string | null;
  team1Bags: BagBreakdown | null;
  team2Bags: BagBreakdown | null;
}

/** A game has one row for a round number, stored or still on its way. */
const isInSlot = (row: MatchRoundRow, { game_id, round_number }: MatchRoundRow): boolean =>
  row.game_id === game_id && row.round_number === round_number;

function optimisticRound(
  matchId: string,
  input: SubmitRoundInput,
  userId: string | undefined
): MatchRoundRow {
  const { net, winner } = cancellationNet({ team1: input.team1Score, team2: input.team2Score });
  return {
    id: optimisticRoundId(input.gameId, input.roundNumber),
    match_id: matchId,
    game_id: input.gameId,
    round_number: input.roundNumber,
    team1_score: input.team1Score,
    team2_score: input.team2Score,
    net_points: net,
    winner_team: winner,
    team1_thrower_id: input.team1ThrowerId,
    team2_thrower_id: input.team2ThrowerId,
    team1_bags_in: input.team1Bags?.bagsIn ?? null,
    team1_bags_on: input.team1Bags?.bagsOn ?? null,
    team1_bags_off: input.team1Bags?.bagsOff ?? null,
    team2_bags_in: input.team2Bags?.bagsIn ?? null,
    team2_bags_on: input.team2Bags?.bagsOn ?? null,
    team2_bags_off: input.team2Bags?.bagsOff ?? null,
    entered_by_user_id: userId ?? null,
    created_at: new Date().toISOString(),
  };
}

export function useRoundMutations(matchId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const queryKey = liveScoringKeys.liveMatch(matchId);

  const submitRound = useMutation({
    // Named so a parked save can be found in the mutation cache and counted.
    mutationKey: liveScoringKeys.submitRound(matchId),
    // `networkMode` is deliberately left at its default of 'online'. That is
    // what parks a save with no signal instead of failing it: `onMutate` still
    // runs, so the round shows in the log, and TanStack sends it by itself when
    // the connection returns. Setting 'always' here would undo LS-03.
    mutationFn: (input: SubmitRoundInput) => {
      if (!user) throw new Error('You must be signed in to score a match');
      return RoundService.insertRound({
        matchId,
        gameId: input.gameId,
        roundNumber: input.roundNumber,
        team1Score: input.team1Score,
        team2Score: input.team2Score,
        team1ThrowerId: input.team1ThrowerId,
        team2ThrowerId: input.team2ThrowerId,
        team1Bags: input.team1Bags,
        team2Bags: input.team2Bags,
        enteredByUserId: user.id,
      });
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<LiveMatchBundle>(queryKey);
      if (previous) {
        queryClient.setQueryData<LiveMatchBundle>(queryKey, {
          ...previous,
          rounds: [...previous.rounds, optimisticRound(matchId, input, user?.id)],
        });
      }
    },
    onSuccess: (saved) => {
      // The stored row takes the place of the one drawn at the press, so Undo
      // can name it at once and does not wait for the refetch. A stored row that
      // is there already came from a newer read than this answer (an admin may
      // have corrected the round since), so it stays.
      queryClient.setQueryData<LiveMatchBundle>(queryKey, (current) => {
        if (!current) return current;
        const held = current.rounds.find((r) => isInSlot(r, saved) && isStoredRound(r));
        const others = current.rounds.filter((r) => !isInSlot(r, saved));
        return { ...current, rounds: [...others, held ?? saved] };
      });
    },
    onError: (error, input) => {
      // Only this round's own row comes out, and out of the log as it stands
      // now. Restoring the snapshot this save took on the way in would also
      // take away every round filed after it — rounds that are still waiting
      // for the signal, and that the notice above still counts as waiting.
      const optimisticId = optimisticRoundId(input.gameId, input.roundNumber);
      queryClient.setQueryData<LiveMatchBundle>(queryKey, (current) =>
        current
          ? { ...current, rounds: current.rounds.filter((round) => round.id !== optimisticId) }
          : current
      );
      if (error instanceof DuplicateRoundError) {
        // True both when another scorer saved it first and when this phone
        // saves again a round whose first save went through but whose reply
        // was lost.
        toast({
          title: 'This round was already saved.',
          description: 'Check the scoreboard.',
        });
      } else {
        toast({
          title: 'Could not save round',
          description: getUIErrorMessage(error),
          variant: 'destructive',
        });
      }
    },
    onSettled: (_data, error, input) => {
      // A refetch returns only what the server has saved, so it would take a
      // round that is still waiting out of the log. Whichever save settles
      // last refreshes for all of them.
      //
      // This save is still `pending` while its own `onSettled` runs, so it has
      // to be left out of the count or it would always see itself waiting. A
      // round is only ever saved once for a game, which is what makes the game
      // and the round number enough to name it.
      const stillWaiting = queryClient
        .getMutationCache()
        .findAll({ mutationKey: liveScoringKeys.submitRound(matchId), status: 'pending' })
        .filter((mutation) => {
          const held = mutation.state.variables as SubmitRoundInput | undefined;
          return !(held?.gameId === input.gameId && held.roundNumber === input.roundNumber);
        });

      // Returned rather than dropped, so a save is not finished until the log
      // is back from the server: the round it filed is off the screen the
      // moment its row is dropped, and a scorer must not be able to file the
      // same round again into a log that has not caught up. One return, so
      // both paths leave this the same way.
      //
      // Limited: the refetch waits as long as the signal is away, and the score
      // buttons are off until this is over. The stored row is in the log by
      // then, so the next round can go in. Not after "already saved": that row is
      // the other phone's, and until it is in the log the next round would take
      // its number, be refused too, and lose its scores.
      if (stillWaiting.length > 0) return undefined;
      const refreshed = queryClient.invalidateQueries({ queryKey });
      return error instanceof DuplicateRoundError ? refreshed : doneInTime(refreshed);
    },
  });

  /**
   * The database lets an admin remove a round in the same moment that another
   * phone adds the next one. That leaves a gap, and it must not pass without a
   * word.
   */
  const warnOfGap = ({ gameId, round }: UndoTarget) => {
    const rounds = queryClient.getQueryData<LiveMatchBundle>(queryKey)?.rounds ?? [];
    const latest = latestRoundOf(rounds, gameId);
    const isFilled = rounds.some(
      (r) => r.game_id === gameId && r.round_number === round.round_number
    );
    if (latest && latest.round_number > round.round_number && !isFilled) {
      toast({
        title: `Round ${latest.round_number} came in at the same moment`,
        description: `Round ${round.round_number} is removed and round ${latest.round_number} is saved. Check the round log.`,
        variant: 'destructive',
      });
    }
  };

  const undoLastRound = useMutation({
    // Not held for a missing signal, unlike a round save. A save held and sent
    // late is recoverable; a delete sent late, after the other scorer went on,
    // is not. Same reasoning as confirmGameComplete in useGameFlow. Failing now
    // puts the round back on screen with the reason.
    networkMode: 'always',
    mutationFn: (target: UndoTarget) => RoundService.undoRound(target),
    onMutate: async (target) => {
      await queryClient.cancelQueries({ queryKey });
      // The newest answer this screen has, read at the press: the question may
      // have been open for a while. A throw here sends nothing.
      const bundle = queryClient.getQueryData<LiveMatchBundle>(queryKey);
      const latest = latestRoundOf(bundle?.rounds ?? [], target.gameId);
      const stale = readStaleUndo(target, latest);
      if (stale) throw new StaleRoundError(staleReason(stale), stale.isGone);
      const game = bundle?.games.find(({ id }) => id === target.gameId);
      if (game?.status === 'completed') {
        throw new StaleRoundError(
          `Game ${target.gameNumber} has ended. Nothing was removed.`,
          false
        );
      }
      if (!isStoredRound(target.round)) {
        throw new StaleRoundError('This round is not filed yet. Nothing was removed.', false);
      }
      queryClient.setQueryData<LiveMatchBundle>(queryKey, (current) =>
        current
          ? { ...current, rounds: current.rounds.filter(({ id }) => id !== target.round.id) }
          : current
      );
      return { removed: latest };
    },
    onError: (error, _target, context) => {
      const isStale = error instanceof StaleRoundError;
      const removed = context?.removed;
      // Only this round goes back, and only into an empty place: a refetch may
      // have brought it, or the round that replaced it, and two rows for one
      // round would count its points twice.
      if (removed && !(isStale && error.isGone)) {
        queryClient.setQueryData<LiveMatchBundle>(queryKey, (current) =>
          current && !current.rounds.some((round) => isInSlot(round, removed))
            ? { ...current, rounds: [...current.rounds, removed] }
            : current
        );
      }
      toast(
        isStale
          ? {
              title: 'The rounds changed',
              description: `${error.message} Check the score. If you still need it, choose Undo again.`,
            }
          : {
              title: 'Could not undo round',
              description: getUIErrorMessage(error),
              variant: 'destructive',
            }
      );
    },
    // Limited: the score buttons are off until this is over. The look at the gap
    // is not: it waits for the log, however late that comes.
    onSettled: async (_data, error, target) => {
      const refreshed = queryClient.invalidateQueries({ queryKey });
      const checked = error ? refreshed : refreshed.then(() => warnOfGap(target));
      await doneInTime(checked);
    },
  });

  return { submitRound, undoLastRound };
}
