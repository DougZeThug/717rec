import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { toast } from '@/hooks/useToast';
import type { Tables } from '@/integrations/supabase/types';
type MatchRoundRow = Tables<'match_rounds'>;
import type { LiveMatchBundle } from '@/services/liveScoring/LiveMatchService';
import { RoundService } from '@/services/liveScoring/RoundService';
import { DuplicateRoundError } from '@/types/errors';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { cancellationNet } from '@/utils/liveScoring/scoring';
import type { BagBreakdown } from '@/utils/liveScoring/types';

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

export interface UndoRoundInput {
  gameId: string;
  roundNumber: number;
}

function optimisticRound(
  matchId: string,
  input: SubmitRoundInput,
  userId: string | undefined
): MatchRoundRow {
  const { net, winner } = cancellationNet({ team1: input.team1Score, team2: input.team2Score });
  return {
    id: `optimistic-${input.gameId}-${input.roundNumber}`,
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
    onError: (error, input) => {
      // Only this round's own row comes out, and out of the log as it stands
      // now. Restoring the snapshot this save took on the way in would also
      // take away every round filed after it — rounds that are still waiting
      // for the signal, and that the notice above still counts as waiting.
      const optimisticId = `optimistic-${input.gameId}-${input.roundNumber}`;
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
    onSettled: (_data, _error, input) => {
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
      return stillWaiting.length > 0 ? undefined : queryClient.invalidateQueries({ queryKey });
    },
  });

  const undoLastRound = useMutation({
    // Not held for a missing signal, unlike a round save. A held delete names a
    // game and a round number and nothing else — RoundService.deleteLastRound
    // filters on those two, and the RLS policy checks only that the round is
    // the game's last — so by the time the signal returns, that slot can hold
    // the other scorer's round, and the replay removes it.
    //
    // Same reasoning as confirmGameComplete in useGameFlow: a save held and
    // sent late is recoverable, a delete sent late against somebody else's work
    // is not. Failing now puts the round back on screen with the reason.
    networkMode: 'always',
    mutationFn: (input: UndoRoundInput) =>
      RoundService.deleteLastRound(input.gameId, input.roundNumber),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<LiveMatchBundle>(queryKey);
      if (previous) {
        queryClient.setQueryData<LiveMatchBundle>(queryKey, {
          ...previous,
          rounds: previous.rounds.filter(
            (r) => !(r.game_id === input.gameId && r.round_number === input.roundNumber)
          ),
        });
      }
      return { previous };
    },
    onError: (error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast({
        title: 'Could not undo round',
        description: getUIErrorMessage(error),
        variant: 'destructive',
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  return { submitRound, undoLastRound };
}
