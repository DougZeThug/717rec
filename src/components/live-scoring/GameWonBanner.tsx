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

interface GameWonBannerProps {
  gameNumber: number;
  nextStep: string;
  team1Name: string;
  team2Name: string;
  winnerSide: TeamSide;
  /** In team order, as they are saved. Only the words put the winner first. */
  totals: { team1: number; team2: number };
  canScore: boolean;
  /** The last round can be undone now, so the advice to undo it is true. */
  canUndo: boolean;
  /** Why the game cannot be ended yet, or null when it can. */
  blockedReason: string | null;
  isConfirming: boolean;
  onConfirm: () => void;
}

// Keep the live region mounted before a win. Its text changes once on
// settlement, independently of the signal, advice and confirmation button.
type AnnouncementProps = Pick<
  GameWonBannerProps,
  'gameNumber' | 'team1Name' | 'team2Name' | 'totals' | 'nextStep'
> & {
  winnerSide: TeamSide | null;
};

export const GameWonAnnouncement = ({
  gameNumber,
  team1Name,
  team2Name,
  totals,
  nextStep,
  winnerSide,
}: AnnouncementProps) => (
  <div role="status" aria-atomic="true" className="sr-only">
    {winnerSide &&
      `Game ${gameNumber}. ${wonGameSentence({ team1: team1Name, team2: team2Name }, totals, winnerSide)}. ${nextStep}`}
  </div>
);

/**
 * Shown once the folded totals cross the winning threshold. Completion is an
 * explicit confirmation so a mis-entered round can still be undone first.
 */
export const GameWonBanner: React.FC<GameWonBannerProps> = ({
  gameNumber,
  nextStep,
  team1Name,
  team2Name,
  winnerSide,
  totals,
  canScore,
  canUndo,
  blockedReason,
  isConfirming,
  onConfirm,
}) => {
  const [isAsking, setIsAsking] = useState(false);
  // The banner and the question say the same words. The question once printed
  // the points in team order, with no names, under a winner-first banner.
  const result = wonGameSentence({ team1: team1Name, team2: team2Name }, totals, winnerSide);

  return (
    // This panel owns the offline message too. Keep the site-wide strip
    // from appearing above the controls as the signal changes.
    <div
      data-score-entry={canScore ? '' : undefined}
      className="rounded-lg border border-primary/50 bg-primary/10 p-[16px] text-center"
    >
      <div className="mb-3 flex items-center justify-center gap-[8px] font-semibold">
        <Trophy className="size-[16px] shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 text-balance [overflow-wrap:anywhere]">
          Game {gameNumber}: {result}.
        </span>
      </div>
      {canScore && (
        <AlertDialog open={isAsking} onOpenChange={setIsAsking}>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              className="h-auto min-h-[48px] w-full whitespace-normal px-[12px]"
              disabled={isConfirming || blockedReason !== null}
            >
              {isConfirming ? 'Ending game…' : `End Game ${gameNumber}`}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="grid-cols-1 gap-[12px] p-[16px] [overflow-wrap:anywhere] [&_button]:h-auto [&_button]:min-h-[44px] [&_button]:whitespace-normal [&_button]:px-2 [&_button]:leading-tight">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-balance leading-tight">
                End Game {gameNumber}? {result}.
              </AlertDialogTitle>
              <AlertDialogDescription>{nextStep}</AlertDialogDescription>
            </AlertDialogHeader>
            {/*
              The dialog stays open across a change in blockedReason — the
              signal drops, or a parked round starts sending, after it was
              opened. The trigger being disabled does not help then: Radix
              closes the dialog on this action whatever the caller does with
              the click, so an ungated confirm looked exactly like ending the
              game and did nothing at all. Say why instead.
            */}
            {blockedReason && (
              <p className="text-xs font-medium text-muted-foreground" role="status">
                {blockedReason}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel>Keep scoring</AlertDialogCancel>
              <AlertDialogAction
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
      )}
      {canScore && <p className="mt-2 text-sm">{nextStep}</p>}
      {canScore && canUndo && (
        <p className="mt-3 text-xs text-muted-foreground">
          Wrong score? Undo the last round instead of ending the game.
        </p>
      )}
      {canScore && blockedReason && (
        <p className="mt-3 text-xs font-medium text-muted-foreground" role="status">
          {blockedReason}
        </p>
      )}
    </div>
  );
};
