import { CheckCircle2, CloudOff, RefreshCw, Smartphone, TriangleAlert } from 'lucide-react';
import React from 'react';

import type { SavedRound } from './RoundSavedNotice';

/** What this phone knows about the rounds it filed. */
export interface RoundDelivery {
  saved: SavedRound | null;
  /** The number of a held round the league refused, until the next save. */
  refusedRound: number | null;
  isOnline: boolean;
  /** Rounds already filed, waiting for the signal. */
  heldCount: number;
}

interface RoundStatusLineProps extends RoundDelivery {
  roundNumber: number;
  hasScores: boolean;
  isSubmitting: boolean;
  hasFailed: boolean;
}

const iconClass = 'mt-0.5 size-3.5 shrink-0';

const HeldRounds: React.FC<Pick<RoundDelivery, 'isOnline' | 'heldCount'>> = ({
  isOnline,
  heldCount,
}) => {
  if (isOnline && heldCount === 0) return null;
  const rounds = heldCount === 1 ? '1 round' : `${heldCount} rounds`;
  if (isOnline) {
    return (
      <p className="flex gap-1.5">
        <RefreshCw className={iconClass} aria-hidden />
        Sending {rounds} held on this phone…
      </p>
    );
  }
  return (
    <p className="flex gap-1.5 text-amber-800 dark:text-amber-400">
      <CloudOff className={iconClass} aria-hidden />
      {heldCount === 0
        ? 'No signal. Press Save Round anyway: it sends when the signal is back. Keep this page open.'
        : `No signal. ${rounds} held, not sent. Keep this page open.`}
    </p>
  );
};

const CurrentRound: React.FC<Omit<RoundStatusLineProps, 'isOnline' | 'heldCount'>> = ({
  saved,
  refusedRound,
  roundNumber,
  hasScores,
  isSubmitting,
  hasFailed,
}) => {
  if (isSubmitting) {
    return (
      <p className="flex gap-1.5">
        <RefreshCw className={iconClass} aria-hidden />
        Sending the round to the league…
      </p>
    );
  }
  if (hasScores && hasFailed) {
    return (
      <p className="flex gap-1.5 text-destructive-text">
        <TriangleAlert className={iconClass} aria-hidden />
        Round {roundNumber} did not save. Your scores are still here. Press Save Round again.
      </p>
    );
  }
  if (hasScores) {
    return (
      <p className="flex gap-1.5">
        <Smartphone className={iconClass} aria-hidden />
        Round {roundNumber} is on this phone only. Not saved yet.
      </p>
    );
  }
  if (refusedRound === roundNumber) {
    return (
      <p className="flex gap-1.5 text-destructive-text">
        <TriangleAlert className={iconClass} aria-hidden />
        Round {roundNumber} did not save. Enter it again.
      </p>
    );
  }
  // Only while it is the round just before this one: after an undo, "Round 4
  // saved" would no longer be true.
  if (saved?.round === roundNumber - 1) {
    return (
      <p className="flex gap-1.5 text-success">
        <CheckCircle2 className={iconClass} aria-hidden />
        Round {saved.round} saved to the league.
      </p>
    );
  }
  return null;
};

/**
 * One line under Save Round that says where the round is: on this phone, held,
 * sent, refused or saved. It keeps its space when it is empty, and it is the
 * last thing in the panel, so the controls above it never move.
 */
export const RoundStatusLine: React.FC<RoundStatusLineProps> = ({
  isOnline,
  heldCount,
  ...current
}) => (
  <div
    role="status"
    data-testid="round-status"
    className="mt-2 min-h-8 space-y-1 text-xs font-medium text-muted-foreground"
  >
    <CurrentRound {...current} />
    <HeldRounds isOnline={isOnline} heldCount={heldCount} />
  </div>
);
