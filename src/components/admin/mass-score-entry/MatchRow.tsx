import { Loader2, RotateCcw, Trash2 } from 'lucide-react';
import React, { useCallback } from 'react';

import { Button } from '@/components/ui/button';
import { scoreLog } from '@/utils/logger';
import { isMatchCompleted } from '@/utils/matchStatus';

import MatchStatusSection from './components/MatchStatusSection';
import ScoreSection from './components/ScoreSection';
import TeamDisplay from './components/TeamDisplay';
import { MatchWithTeams } from './types';
import {
  getMatchDisplayName,
  getRealMatchId,
  getUnsubmittableHint,
} from './utils/submissionEligibility';

// Clear removes its own button, so keyboard focus would fall to the page. Send it to the
// same match's score buttons instead (the saved result, or the first one), so the admin can
// pick the right score at once. It runs after the re-render, and the row may be a new
// element by then, so it looks the buttons up by match id.
const focusScoresAfterClear = (matchId: string) => {
  setTimeout(() => {
    const buttons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('button[aria-pressed][data-match-id]')
    ).filter((button) => getRealMatchId(button.dataset.matchId ?? '') === matchId);
    (
      buttons.find((button) => button.getAttribute('aria-pressed') === 'true') ?? buttons[0]
    )?.focus();
  }, 0);
};

interface MatchRowProps {
  match: MatchWithTeams;
  index: number;
  hasError?: boolean;
  errorMessage?: string;
  onScoreChange: (team1Score: number, team2Score: number) => void;
  onGameWinsChange: (team1GameWins: number, team2GameWins: number) => void;
  onMarkCompleted: (checked: boolean) => void;
  onClearError?: (matchId: string) => void;
  onClearMatch?: (matchId: string) => void;
  onDelete?: (matchId: string) => void;
}

const MatchRow: React.FC<MatchRowProps> = ({
  match,
  index,
  hasError: propHasError = false,
  errorMessage,
  onScoreChange,
  onGameWinsChange,
  onMarkCompleted,
  onClearError,
  onClearMatch,
  onDelete,
}) => {
  // Each row shows only its own submit. The page-wide flag used to mark every
  // row as submitting, even rows that were not in the batch.
  const isSubmitting = Boolean(match.isSubmitting);
  const hasError = match.submitError || propHasError;
  const unsubmittableHint = getUnsubmittableHint(match);
  const realMatchId = getRealMatchId(match.id);
  scoreLog(`MatchRow render for match ${match.id}:`, {
    matchId: match.id,
    index,
    isCompleted: match.iscompleted,
    scores: `${match.team1Score}-${match.team2Score}`,
    gameWins: `${match.team1_game_wins}-${match.team2_game_wins}`,
    isValid: match.isValid,
    isEdited: match.isEdited,
  });

  const handleAutoComplete = useCallback(() => {
    scoreLog(`MatchRow: Auto-completing match ${match.id} at index ${index}`);
    onMarkCompleted(true);
  }, [match.id, index, onMarkCompleted]);

  const handleScoreChangeWrapper = useCallback(
    (scores: { team1Score: number; team2Score: number }) => {
      onScoreChange(scores.team1Score, scores.team2Score);
    },
    [onScoreChange]
  );

  const handleGameWinsChangeWrapper = useCallback(
    (gameWins: { team1GameWins: number; team2GameWins: number }) => {
      onGameWinsChange(gameWins.team1GameWins, gameWins.team2GameWins);
    },
    [onGameWinsChange]
  );

  const handleClearError = useCallback(() => {
    onClearError?.(realMatchId);
  }, [onClearError, realMatchId]);

  return (
    <div
      className={`space-y-4 px-3 py-4 rounded-lg bg-background border transition-colors ${
        isSubmitting
          ? 'border-primary/50 bg-primary/5'
          : hasError
            ? 'border-destructive'
            : 'border-border'
      }`}
    >
      {/* Submission Status Indicator */}
      {isSubmitting && (
        <div className="flex items-center gap-2 text-sm text-primary">
          <Loader2 className="size-4 animate-spin" />
          <span>Submitting...</span>
        </div>
      )}

      {unsubmittableHint && !isSubmitting && (
        <div className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
          {unsubmittableHint}
        </div>
      )}

      {/* Team Names Display - Stacked vertical layout */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <TeamDisplay team={match.team1} align="left" />
          {onDelete && (
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-destructive-text shrink-0"
              onClick={() => {
                onDelete(realMatchId);
              }}
              disabled={isSubmitting}
              aria-label="Delete match"
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
        <span className="text-muted-foreground text-xs text-center py-0.5">vs</span>
        <div className="flex justify-end">
          <TeamDisplay team={match.team2} align="right" />
        </div>
      </div>

      {/* Score Section */}
      <ScoreSection
        match={match}
        onScoreChange={handleScoreChangeWrapper}
        onGameWinsChange={handleGameWinsChangeWrapper}
        onAutoComplete={handleAutoComplete}
        isSubmitting={isSubmitting}
        hasError={hasError}
        errorMessage={errorMessage}
        onClearError={handleClearError}
      />

      {/* Match status and the Clear button. Under 359px wide they cannot share one row: wrap
          there only. */}
      <div className="flex items-center justify-between pt-2 max-[359px]:flex-wrap max-[359px]:gap-2">
        <MatchStatusSection
          isCompleted={isMatchCompleted(match)}
          isEdited={match.isEdited ?? false}
          isValid={match.isValid ?? false}
          disabled={isSubmitting}
        />
        {/* Clear undoes a wrong tap before Submit: the row goes back to its saved score. */}
        {onClearMatch && match.isEdited && !isSubmitting && (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => {
              onClearMatch(realMatchId);
              focusScoresAfterClear(realMatchId);
            }}
            aria-label={`Clear unsaved score for ${getMatchDisplayName(match)}`}
          >
            <RotateCcw className="size-4" />
            Clear
          </Button>
        )}
      </div>
    </div>
  );
};

export default MatchRow;
