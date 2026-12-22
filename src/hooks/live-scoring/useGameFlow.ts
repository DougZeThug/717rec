import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { removeToast, toast } from '@/hooks/useToast';
import type { LiveMatchBundle } from '@/services/liveScoring/LiveMatchService';
import { LiveMatchService } from '@/services/liveScoring/LiveMatchService';
import { getUIErrorMessage } from '@/utils/errorHandler';

import { liveScoringKeys } from './liveScoringKeys';
import { forgetReopen, noteReopen } from './reopenNotes';

export interface StartGameInput {
  gameNumber: number;
  team1Id: string;
  team2Id: string;
  team1PlayerIds: string[];
  team2PlayerIds: string[];
}

export interface CompleteGameInput {
  gameId: string;
  winnerTeamId: string;
  finalTotals: { team1: number; team2: number };
  /** The raw `games.updated_at` the screen loaded. Never reformat it. */
  seenUpdatedAt: string;
}

/**
 * How long a start waits for the server's copy of the match, after a failure
 * and after a success. The read can stall (a retry paused while offline, a
 * slow server), and "Starting…" must not stay on screen for it.
 */
const START_CHECK_MS = 5000;

/** True when `work` succeeds within START_CHECK_MS; false when it fails or takes longer. */
const doneInTime = (work: Promise<unknown>): Promise<boolean> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), START_CHECK_MS);
  });
  return Promise.race([
    work.then(
      () => true,
      () => false
    ),
    timeUp,
  ]).finally(() => clearTimeout(timer));
};

export function useGameFlow(matchId: string) {
  const queryClient = useQueryClient();
  const queryKey = liveScoringKeys.liveMatch(matchId);
  const invalidate = () => queryClient.invalidateQueries({ queryKey });

  const onError = (title: string) => (error: unknown) => {
    toast({ title, description: getUIErrorMessage(error), variant: 'destructive' });
  };

  // The "We couldn’t confirm Game N started" toast, while it is up. When a
  // later press shows that game did start, it comes down at once, so the doubt
  // never sits on screen next to a game that is running.
  const startWarning = useRef<{ gameNumber: number; toastId: string } | null>(null);
  const clearStartWarning = (gameNumber: number) => {
    if (startWarning.current?.gameNumber !== gameNumber) return;
    removeToast(startWarning.current.toastId);
    startWarning.current = null;
  };

  const startGame = useMutation({
    // One call, one transaction. This used to be createGame followed by both
    // line-ups under Promise.all, with nothing wrapping the three writes:
    // Promise.all does not cancel the sibling when one rejects, so a single
    // failed line-up write left a committed in-progress game with one side
    // rostered and the other empty, and onError only raised a toast.
    mutationFn: (input: StartGameInput) =>
      LiveMatchService.startGameWithRoster(
        matchId,
        input.gameNumber,
        input.team1Id,
        input.team1PlayerIds,
        input.team2Id,
        input.team2PlayerIds
      ),
    // Ask the server before saying it failed. When the reply is lost the game
    // may well have started: start_game_with_roster inserts with ON CONFLICT
    // (match_id, game_number) DO NOTHING, so the game exists at most once and
    // a second tap cannot make another. If the game is there, say so plainly
    // instead of "Could not start game" over a game that is running.
    onError: async (error: unknown, input: StartGameInput) => {
      // Wait at most START_CHECK_MS, then go by what the screen has. A read
      // that is paused (offline) ends at once but brings nothing new.
      const reached =
        (await doneInTime(queryClient.refetchQueries({ queryKey }, { throwOnError: true }))) &&
        queryClient.getQueryState(queryKey)?.fetchStatus !== 'paused';
      const bundle = queryClient.getQueryData<LiveMatchBundle>(queryKey);
      if (bundle?.games.some((game) => game.game_number === input.gameNumber)) {
        clearStartWarning(input.gameNumber);
        toast({
          title: `Game ${input.gameNumber} is under way`,
          description: 'It was saved. Keep scoring.',
        });
        return;
      }
      // The server could not be asked, so the game may or may not be saved.
      if (!reached) {
        // A second doubt about the same game replaces the first.
        clearStartWarning(input.gameNumber);
        const warning = toast({
          title: `We couldn’t confirm Game ${input.gameNumber} started`,
          description:
            'Check your connection and press Start Game again. Pressing it twice still makes one game.',
          variant: 'destructive',
        });
        startWarning.current = { gameNumber: input.gameNumber, toastId: warning.id };
        return;
      }
      // The server answered and the game is not there: the refusal replaces
      // any earlier doubt about the same game, so the two never sit together.
      clearStartWarning(input.gameNumber);
      onError('Could not start game')(error);
    },
    onSuccess: (_game, input) => clearStartWarning(input.gameNumber),
    // Bounded too: a stalled read here would also keep "Starting…" up. After
    // a failure onError has already asked the server, so do not wait again:
    // its message says "press Start Game again", and the button must be free.
    onSettled: (_data, error) => (error ? undefined : doneInTime(invalidate())),
  });

  const confirmGameComplete = useMutation({
    // Not parked for a missing signal, unlike a round save. This carries a
    // snapshot of the folded totals, and a round held at the same moment can
    // still be refused before this would replay — which would file a finished
    // game whose score, and possibly whose winner, the recorded rounds do not
    // agree with. Failing now and leaving the banner up is recoverable; a wrong
    // result written later is not.
    networkMode: 'always',
    mutationFn: (input: CompleteGameInput) =>
      LiveMatchService.completeGame(
        input.gameId,
        input.winnerTeamId,
        input.finalTotals,
        input.seenUpdatedAt
      ),
    onError: onError('Could not complete game'),
    onSettled: invalidate,
  });

  const reopenGame = useMutation({
    // Note the reopen while the old status is still known, so the live
    // connection can announce it even if onSettled's refetch gets there first
    // and overwrites the status it would otherwise have checked. See
    // reopenNotes.ts.
    onMutate: (gameId: string) => {
      const bundle = queryClient.getQueryData<LiveMatchBundle>(queryKey);
      const game = bundle?.games.find((g) => g.id === gameId);
      if (game?.status === 'completed') noteReopen(queryClient, matchId, gameId);
    },
    mutationFn: (gameId: string) => LiveMatchService.reopenGame(gameId),
    onError: (error: unknown, gameId: string) => {
      // Nothing was reopened, so there is nothing to announce.
      forgetReopen(queryClient, matchId, gameId);
      onError('Could not reopen game')(error);
    },
    onSettled: invalidate,
  });

  return { startGame, confirmGameComplete, reopenGame };
}
