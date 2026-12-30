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
import {
  NOTHING_REMOVED,
  readStaleUndo,
  type RoundIdentity,
  type UndoTarget,
} from '@/utils/liveScoring/undoRound';

import { scoringDialog, scoringDialogButton } from './scoringDialog';
import { useQuestionClosedNotice } from './useQuestionClosedNotice';

interface LiveScoringControlsProps {
  /** The reader may score this match now. It can end while a question is open. */
  canScore: boolean;
  gameId: string;
  gameNumber: number;
  /** The last round of that game now, or null when there is none. */
  lastRound: RoundIdentity | null;
  /** Why nothing can be undone at the moment, or null when it can. */
  blockedReason: string | null;
  isUndoing: boolean;
  /** Gets the round the question was about, never "the last one" of the moment. */
  onUndo: (target: UndoTarget) => void;
  /** Takes the reader to the score, after the question was overtaken. */
  onCheckScore: () => void;
  soundEnabled: boolean;
  onSoundEnabledChange: (enabled: boolean) => void;
}

type UndoRoundDialogProps = Omit<LiveScoringControlsProps, 'soundEnabled' | 'onSoundEnabledChange'>;

/** Why the open question is over without a yes, in two short sentences. */
interface Outcome {
  change: string;
  result: string;
}

/** What overtook the open question, or null while it can still be answered. */
const readOutcome = (
  asked: UndoTarget,
  {
    gameId,
    gameNumber,
    lastRound,
    blockedReason,
    canScore,
  }: Pick<
    UndoRoundDialogProps,
    'gameId' | 'gameNumber' | 'lastRound' | 'blockedReason' | 'canScore'
  >
): Outcome | null => {
  if (!canScore) {
    return { change: 'You can’t score this match any more.', result: NOTHING_REMOVED };
  }
  if (gameId !== asked.gameId) {
    return { change: `Game ${gameNumber} is on the screen now.`, result: NOTHING_REMOVED };
  }
  return (
    readStaleUndo(asked, lastRound) ??
    (blockedReason ? { change: blockedReason, result: NOTHING_REMOVED } : null)
  );
};

const UndoRoundDialog: React.FC<UndoRoundDialogProps> = ({
  isUndoing,
  onUndo,
  onCheckScore,
  ...now
}) => {
  const { gameId, gameNumber, lastRound, blockedReason, canScore } = now;
  // The round as it was when the scorer asked. It and the outcome stand after
  // the dialog closes, so the words do not change while it fades out.
  const [asked, setAsked] = useState<UndoTarget | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // A question that was overtaken does not come back, also not when the signal
  // does: "Undo round" must not appear under a thumb that is on its way.
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const latest = isOpen && asked ? readOutcome(asked, now) : null;
  if (latest && latest.change !== outcome?.change) setOutcome(latest);

  const checkButton = useRef<HTMLButtonElement>(null);
  const isOvertaken = outcome !== null;
  useEffect(() => {
    if (isOvertaken) checkButton.current?.focus({ preventScroll: true });
  }, [isOvertaken]);

  // The game ended on another phone: the panel goes away and takes the
  // question with it.
  const question = useQuestionClosedNotice('The undo was closed. Nothing was removed.');

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (open) {
          setAsked(lastRound && { gameId, gameNumber, round: lastRound });
          setOutcome(null);
        }
        question.setOpen(open);
        setIsOpen(open);
      }}
    >
      {canScore && (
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
      )}
      <AlertDialogContent
        className={scoringDialog}
        onCloseAutoFocus={(event) => {
          if (!outcome) return;
          event.preventDefault();
          onCheckScore();
        }}
      >
        {/* The words are swapped inside one live region: heard once, as one. */}
        <AlertDialogHeader role="status">
          <AlertDialogTitle>{outcome ? outcome.change : 'Undo last round?'}</AlertDialogTitle>
          <AlertDialogDescription className={outcome ? 'text-base text-foreground' : undefined}>
            {outcome
              ? outcome.result
              : asked &&
                `This removes round ${asked.round.round_number} (${asked.round.team1_score}–${asked.round.team2_score}) from Game ${asked.gameNumber}. You can re-enter it afterwards.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {outcome ? (
            <AlertDialogAction ref={checkButton} className={scoringDialogButton}>
              Check score
            </AlertDialogAction>
          ) : (
            <>
              <AlertDialogCancel className={scoringDialogButton}>Keep round</AlertDialogCancel>
              <AlertDialogAction
                className={scoringDialogButton}
                // A second tap, in the same moment or on the button as it fades
                // out, finds the question answered and undoes nothing more.
                onClick={() => {
                  if (!question.isOpen() || !asked) return;
                  question.setOpen(false);
                  onUndo(asked);
                }}
              >
                Undo round
              </AlertDialogAction>
            </>
          )}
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
  // Hidden, not gone, for a reader who may not score any more: an open question
  // stands outside this box, and has to say so.
  <div className={undo.canScore ? 'flex flex-wrap items-center justify-between gap-3' : 'hidden'}>
    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-muted-foreground">
      <Switch checked={soundEnabled} onCheckedChange={onSoundEnabledChange} />
      Sound
    </label>
    <UndoRoundDialog {...undo} />
  </div>
);
