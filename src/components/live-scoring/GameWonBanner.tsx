import { Trophy } from 'lucide-react';
import React, { useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { type TeamSide, wonGameSentence } from '@/utils/liveScoring/matchRecap';

import { scoringDialog, scoringDialogButton } from './scoringDialog';
import { useQuestionClosedNotice } from './useQuestionClosedNotice';

interface GameWonBannerProps {
  gameNumber: number;
  team1Name: string;
  team2Name: string;
  winnerSide: TeamSide;
  /** In team order, as they are saved. Only the words put the winner first. */
  totals: { team1: number; team2: number };
  /** What follows once the game is ended: "set up Game 2". */
  nextStep: string | null;
  canScore: boolean;
  /** The last round can be undone now, so the advice to undo it is true. */
  canUndo: boolean;
  /** Why the game cannot be ended yet, or null when it can. */
  blockedReason: string | null;
  isConfirming: boolean;
  onConfirm: () => void;
}

/**
 * Shown once the folded totals cross the winning threshold. Completion is an
 * explicit confirmation so a mis-entered round can still be undone first.
 */
export const GameWonBanner: React.FC<GameWonBannerProps> = ({
  gameNumber,
  team1Name,
  team2Name,
  winnerSide,
  totals,
  nextStep,
  canScore,
  canUndo,
  blockedReason,
  isConfirming,
  onConfirm,
}) => {
  const [isAsking, setIsAsking] = useState(false);
  const question = useQuestionClosedNotice(
    'The question to end the game was closed. Check the score.'
  );
  // The banner and the question say the same words. The question once printed
  // the points in team order, with no names, under a winner-first banner.
  const result = wonGameSentence({ team1: team1Name, team2: team2Name }, totals, winnerSide);

  return (
    // data-score-entry: paper.css hides the site's offline bar while a scorer
    // has this on screen. The bar comes and goes with the signal, and pushed the
    // button down; the line under the button says the same.
    <div
      className="rounded-lg border border-primary/50 bg-primary/10 p-4 text-center"
      data-score-entry={canScore ? '' : undefined}
    >
      <div className="flex items-center justify-center gap-2 font-semibold">
        <Trophy className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          Game {gameNumber}: {result}.
        </span>
      </div>
      {nextStep && <p className="mt-1 text-sm">Next: {nextStep}.</p>}
      {canScore && (
        <>
          <AlertDialog
            open={isAsking}
            onOpenChange={(open) => {
              question.setOpen(open);
              setIsAsking(open);
            }}
          >
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                className="mt-3 min-h-[48px] w-full"
                disabled={isConfirming || blockedReason !== null}
              >
                {isConfirming ? 'Ending game…' : `End Game ${gameNumber}`}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className={scoringDialog}>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  End Game {gameNumber}? {result}.
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {nextStep
                    ? `Next: ${nextStep}.`
                    : 'The next game (or the match result) comes after this.'}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {/*
                The dialog stays open across a change in blockedReason — the
                signal drops, or a parked round starts sending, after it was
                opened. The trigger being disabled does not help then: Radix
                closes the dialog on this action whatever the caller does with
                the click, so an ungated confirm looked exactly like ending the
                game and did nothing at all. Say why instead, in room kept free
                for it: the buttons below must not move.
              */}
              <p
                className="min-h-8 text-center text-xs font-medium text-muted-foreground sm:text-left"
                role="status"
              >
                {blockedReason}
              </p>
              <AlertDialogFooter>
                <AlertDialogCancel className={scoringDialogButton}>Keep scoring</AlertDialogCancel>
                <AlertDialogAction
                  className={scoringDialogButton}
                  // The first press closes the dialog, and the button fades out
                  // for a moment: the second half of a double tap ends nothing.
                  onClick={() => isAsking && onConfirm()}
                  disabled={blockedReason !== null}
                >
                  End game
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {/*
            Under the button, with room for two lines at all times. Above it,
            this line pushed the button up the moment the signal came back.
          */}
          <div className="mt-2 min-h-8 text-xs text-muted-foreground" data-testid="end-game-note">
            <p role="status" className="font-medium">
              {blockedReason}
            </p>
            {canUndo && <p>Wrong score? Undo the last round instead of ending the game.</p>}
          </div>
        </>
      )}
    </div>
  );
};
