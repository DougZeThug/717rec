import { Undo2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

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
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/useToast';
import { readStaleUndo, type RoundIdentity, type UndoTarget } from '@/utils/liveScoring/undoRound';

interface LiveScoringControlsProps {
  gameId: string;
  gameNumber: number;
  /** The last round of that game now, or null when there is none. */
  lastRound: RoundIdentity | null;
  /** Why nothing can be undone at the moment, or null when it can. */
  blockedReason: string | null;
  isUndoing: boolean;
  /** Gets the round the question was about, never "the last one" of the moment. */
  onUndo: (target: UndoTarget) => void;
  soundEnabled: boolean;
  onSoundEnabledChange: (enabled: boolean) => void;
}

type UndoRoundDialogProps = Pick<
  LiveScoringControlsProps,
  'gameId' | 'gameNumber' | 'lastRound' | 'blockedReason' | 'isUndoing' | 'onUndo'
>;

/** Why the open question cannot be answered with yes any more, or null. */
const readProblem = (
  asked: UndoTarget,
  {
    gameId,
    gameNumber,
    lastRound,
    blockedReason,
  }: Pick<UndoRoundDialogProps, 'gameId' | 'gameNumber' | 'lastRound' | 'blockedReason'>
): string | null => {
  if (gameId !== asked.gameId) {
    return `Game ${gameNumber} is on the screen now. Nothing was removed.`;
  }
  return readStaleUndo(asked, lastRound)?.reason ?? blockedReason;
};

const UndoRoundDialog: React.FC<UndoRoundDialogProps> = ({ isUndoing, onUndo, ...now }) => {
  const { gameId, gameNumber, lastRound, blockedReason } = now;
  // The round as it was when the scorer asked. It and the last warning stand
  // after the dialog closes, so the words do not change while it fades out.
  const [asked, setAsked] = useState<UndoTarget | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [closedWith, setClosedWith] = useState<string | null>(null);
  const problem = isOpen && asked ? readProblem(asked, now) : closedWith;

  // The game ended on another phone, or this one may not score any more: the
  // panel goes away and takes the question with it. Say so, unless the scorer
  // left the page.
  const openOn = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (openOn.current !== window.location.pathname) return;
      toast({
        title: 'The match changed',
        description: 'The undo was closed. Nothing was removed.',
      });
    },
    []
  );

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (open) setAsked(lastRound && { gameId, gameNumber, round: lastRound });
        else setClosedWith(problem);
        openOn.current = open ? window.location.pathname : null;
        setIsOpen(open);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-[44px] gap-1.5"
          disabled={!lastRound || blockedReason !== null || isUndoing}
        >
          <Undo2 className="size-4" aria-hidden />
          {isUndoing ? 'Undoing…' : 'Undo last round'}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Undo last round?</AlertDialogTitle>
          <AlertDialogDescription>
            {asked &&
              `This removes round ${asked.round.round_number} (${asked.round.team1_score}–${asked.round.team2_score}) from Game ${asked.gameNumber}. You can re-enter it afterwards.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {/* Room for two lines at all times: a warning must not move the buttons. */}
        <p role="status" className="min-h-10 text-center text-sm font-medium sm:text-left">
          {problem && `${problem} Close this and check the score.`}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel>{problem ? 'Close' : 'Keep round'}</AlertDialogCancel>
          <AlertDialogAction
            // A second tap, in the same moment or on the button as it fades out,
            // finds the question answered and undoes nothing more.
            onClick={() => {
              if (openOn.current === null || !asked || problem) return;
              openOn.current = null;
              onUndo(asked);
            }}
            disabled={problem !== null}
          >
            Undo round
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export const LiveScoringControls: React.FC<LiveScoringControlsProps> = ({
  soundEnabled,
  onSoundEnabledChange,
  ...undo
}) => (
  <div className="flex items-center justify-between gap-3">
    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-muted-foreground">
      <Switch checked={soundEnabled} onCheckedChange={onSoundEnabledChange} />
      Sound
    </label>
    <UndoRoundDialog {...undo} />
  </div>
);
