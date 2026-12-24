import React from 'react';

import { Button } from '@/components/ui/button';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

import { MatchStatusBadge } from './MatchStatusBadge';
import { ReadOnlyNotice } from './ReadOnlyNotice';
import type { ByeEligibility } from './useMatchEditorState';

// What a signed-out visitor or a non-admin sees instead of the score editors:
// scores as plain text, no Save, no status buttons. Kept apart from the editors
// so each file stays shallow and the admin markup stays untouched.

interface AccessNoticeProps {
  accessLoading?: boolean;
  accessCheckFailed?: boolean;
  onRetryAccessCheck?: () => void;
}

export interface ReadOnlyGame {
  id: number;
  number: number;
  opponent1_score: number | null;
  opponent2_score: number | null;
}

/** Game-by-game scores, the same for an admin and a visitor. */
export const GamesList: React.FC<{ games: ReadOnlyGame[] }> = ({ games }) => {
  if (games.length === 0) return null;
  return (
    <div className="space-y-2">
      <Label>Games</Label>
      <div className="space-y-1 text-sm text-muted-foreground">
        {games.map((game) => (
          <div key={game.id} className="flex justify-between">
            <span>Game {game.number}:</span>
            <span>
              {game.opponent1_score ?? '-'} - {game.opponent2_score ?? '-'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/** One team's name with its score, as text. */
const ScoreRow: React.FC<{ name: string; score: number }> = ({ name, score }) => (
  <div className="flex justify-between gap-2">
    <span>{name}</span>
    <span className="font-semibold">{score}</span>
  </div>
);

interface ReadOnlyRegularViewProps extends AccessNoticeProps {
  opponent1Name: string;
  opponent2Name: string;
  opponent1Score: number;
  opponent2Score: number;
  games: ReadOnlyGame[];
  status?: number;
  onClose: () => void;
}

/** A regular match, read-only. */
export const ReadOnlyRegularView: React.FC<ReadOnlyRegularViewProps> = ({
  opponent1Name,
  opponent2Name,
  opponent1Score,
  opponent2Score,
  games,
  status,
  onClose,
  accessLoading,
  accessCheckFailed,
  onRetryAccessCheck,
}) => (
  <DialogContent className="sm:max-w-[500px]">
    <DialogHeader>
      <DialogTitle>Match Score</DialogTitle>
      <DialogDescription className="sr-only">
        Scores for this match. Only admins can change them.
      </DialogDescription>
    </DialogHeader>

    <MatchStatusBadge status={status} readOnly />

    <div className="space-y-6 py-4">
      <div className="space-y-2">
        <ScoreRow name={opponent1Name} score={opponent1Score} />
        <ScoreRow name={opponent2Name} score={opponent2Score} />
      </div>

      <GamesList games={games} />
    </div>

    <ReadOnlyNotice
      accessLoading={accessLoading}
      accessCheckFailed={accessCheckFailed}
      onRetryAccessCheck={onRetryAccessCheck}
    />
    <div className="flex justify-end">
      <Button variant="outline" onClick={onClose}>
        Close
      </Button>
    </div>
  </DialogContent>
);

interface ByeSentenceProps {
  teamName: string;
  /** False when the empty side still waits for a team. */
  isBye: boolean;
}

/** What a match with one team is, the same for an admin and a visitor. */
export const ByeSentence: React.FC<ByeSentenceProps> = ({ teamName, isBye }) => (
  <div className="text-center py-2 sm:py-4">
    <p className="text-lg sm:text-xl font-semibold px-2">
      {isBye ? `${teamName} has a bye` : `${teamName} is waiting for an opponent.`}
    </p>
    {isBye && (
      <p className="text-xs sm:text-sm text-muted-foreground mt-2">
        No match to play. They go on to the next round.
      </p>
    )}
  </div>
);

interface ReadOnlyByeViewProps extends AccessNoticeProps, ByeSentenceProps {
  byeEligible: ByeEligibility | null;
  status?: number;
  onClose: () => void;
}

/** A match with one team, read-only: no status buttons, no score, no Award Win. */
export const ReadOnlyByeView: React.FC<ReadOnlyByeViewProps> = ({
  teamName,
  isBye,
  byeEligible,
  status,
  onClose,
  accessLoading,
  accessCheckFailed,
  onRetryAccessCheck,
}) => (
  <DialogContent className="max-w-[95vw] sm:max-w-[500px] max-h-[90vh] supports-[height:90dvh]:max-h-[90dvh] overflow-y-auto">
    <DialogHeader>
      <DialogTitle className="text-base sm:text-lg">{isBye ? 'Bye' : 'Match'}</DialogTitle>
      <DialogDescription className="sr-only">
        This match has no score. Only admins can change it.
      </DialogDescription>
    </DialogHeader>

    {/* A bye has no match to finish, so "Final score recorded" would be wrong. */}
    {!isBye && <MatchStatusBadge status={byeEligible?.currentStatus ?? status} readOnly />}

    <div className="py-2 sm:py-4">
      <ByeSentence teamName={teamName} isBye={isBye} />
    </div>

    <ReadOnlyNotice
      accessLoading={accessLoading}
      accessCheckFailed={accessCheckFailed}
      onRetryAccessCheck={onRetryAccessCheck}
    />
    <div className="flex flex-col sm:flex-row justify-end gap-2">
      <Button variant="outline" onClick={onClose} className="w-full sm:w-auto">
        Close
      </Button>
    </div>
  </DialogContent>
);
