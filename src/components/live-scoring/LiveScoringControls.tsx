import { onlineManager } from '@tanstack/react-query';
import { Undo2 } from 'lucide-react';
import React, { useEffect, useEffectEvent, useState } from 'react';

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
import type { UndoRoundInput } from '@/hooks/live-scoring/useRoundMutations';
import { toast } from '@/hooks/useToast';

interface LiveScoringControlsProps {
  canScore: boolean;
  canUndo: boolean;
  isUndoing: boolean;
  lastRound: UndoRoundInput | null;
  onUndo: (target: UndoRoundInput) => void;
  onStale: () => void;
  soundEnabled: boolean;
  onSoundEnabledChange: (enabled: boolean) => void;
}

/** A reason closes this decision, even if realtime catches up before the next paint. */
const undoCancellation = (
  target: UndoRoundInput,
  latest: UndoRoundInput | null,
  canScore: boolean,
  available: boolean
) => {
  if (!canScore) return 'You no longer have access to score this match.';
  if (
    !latest ||
    latest.roundId !== target.roundId ||
    latest.gameId !== target.gameId ||
    latest.roundNumber !== target.roundNumber ||
    latest.team1Score !== target.team1Score ||
    latest.team2Score !== target.team2Score
  )
    return 'The last round changed. Check the score before trying again.';
  return available ? null : 'Scoring is paused. Wait for the score to sync and try again.';
};

export const LiveScoringControls: React.FC<LiveScoringControlsProps> = ({
  canScore,
  canUndo,
  isUndoing,
  lastRound,
  onUndo,
  onStale,
  soundEnabled,
  onSoundEnabledChange,
}) => {
  // The dialog owns the row the scorer saw, even as the live log changes.
  const [dialog, setDialog] = useState<UndoRoundInput | string | null>(null);
  const target = typeof dialog === 'string' ? null : dialog;
  const available = canScore && canUndo && !isUndoing && lastRound !== null;
  const cancellation = target && undoCancellation(target, lastRound, canScore, available);
  // A return of signal or permission must never revive the previous decision.
  if (cancellation) setDialog(cancellation);
  const stale = Boolean(cancellation);
  const refresh = useEffectEvent(onStale);
  useEffect(() => {
    if (typeof dialog !== 'string') return;
    toast({ title: 'Undo canceled', description: dialog });
    refresh();
  }, [dialog]);

  useEffect(() => {
    if (!target) return undefined;
    // A disconnect and reconnect can share a render. The old decision is
    // spent on the first disconnect, even if the next render is online.
    return onlineManager.subscribe((online) => {
      if (!online) setDialog('The signal dropped. Check the score after reconnecting.');
    });
  }, [target]);

  if (!canScore) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-muted-foreground">
        <Switch checked={soundEnabled} onCheckedChange={onSoundEnabledChange} />
        Sound
      </label>
      <AlertDialog
        open={target !== null && !stale}
        onOpenChange={(open) => setDialog(open && available ? { ...lastRound } : null)}
      >
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-[44px] gap-1.5"
            disabled={!available}
          >
            <Undo2 className="size-4" aria-hidden />
            {isUndoing ? 'Undoing…' : 'Undo last round'}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent className="grid-cols-1 gap-[12px] p-[16px] [overflow-wrap:anywhere] [&_button]:h-auto [&_button]:min-h-[44px] [&_button]:whitespace-normal [&_button]:px-2 [&_button]:leading-tight">
          <AlertDialogHeader>
            <AlertDialogTitle>Undo last round?</AlertDialogTitle>
            <AlertDialogDescription>
              {target &&
                `This removes round ${target.roundNumber} (${target.team1Score}–${target.team2Score}) from the game. You can re-enter it afterwards.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep round</AlertDialogCancel>
            <AlertDialogAction
              disabled={!target || stale}
              onClick={() => target && !stale && onUndo(target)}
            >
              Undo round
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
