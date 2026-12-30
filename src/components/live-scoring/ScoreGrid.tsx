import { Check } from 'lucide-react';
import React, { useEffect, useId, useRef, useState } from 'react';

import { useSameSpotGuard } from '@/hooks/live-scoring/useSameSpotGuard';
import { cn } from '@/lib/utils';
import {
  getAmbiguousOptions,
  getBagBreakdown,
  isAmbiguousScore,
} from '@/utils/liveScoring/bagBreakdown';

import { ScoreButtons } from './ScoreButtons';

interface ScoreGridProps {
  teamName: string;
  accent: 'blue' | 'red';
  selectedScore: number | null;
  selectedBagsIn: number | undefined;
  onSelectScore: (score: number) => void;
  onSelectBagsIn: (bagsIn: number) => void;
  disabled?: boolean;
}

interface BagChoiceProps {
  teamName: string;
  score: number;
  selectedBagsIn: number | undefined;
  disabled: boolean;
  onSelectBagsIn: (bagsIn: number, event: React.MouseEvent) => void;
  onChangePoints: (event: React.MouseEvent) => void;
  ref: React.Ref<HTMLDivElement>;
}

/** The two ways to reach a 3, 4 or 6, in the space the number grid held. */
const BagChoice: React.FC<BagChoiceProps> = ({
  teamName,
  score,
  selectedBagsIn,
  disabled,
  onSelectBagsIn,
  onChangePoints,
  ref,
}) => {
  const questionId = useId();
  return (
    // absolute, over the grid it covers: the grid keeps the space, so nothing
    // below can move. Very large text scrolls in here instead.
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-labelledby={questionId}
      className="absolute inset-0 flex flex-col gap-1.5 overflow-y-auto focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
    >
      <p id={questionId} className="shrink-0 text-sm font-semibold leading-5">
        <span className="line-clamp-2 [overflow-wrap:anywhere]">
          {teamName}: {score} points
        </span>
        <span className="block">How many in the hole?</span>
      </p>
      <div className="grid flex-1 grid-cols-2 gap-1.5">
        {getAmbiguousOptions(score).map((bagsIn) => {
          const isChosen = selectedBagsIn === bagsIn;
          return (
            <button
              key={bagsIn}
              type="button"
              disabled={disabled}
              aria-pressed={isChosen}
              onClick={(event) => onSelectBagsIn(bagsIn, event)}
              className={cn(
                'flex min-h-[52px] items-center justify-center gap-1 border border-foreground text-base font-bold tabular-nums',
                // No hover fill: a phone keeps it under the finger that just
                // tapped the 6, and an answer nobody gave looks half chosen.
                isChosen ? 'bg-paper-orange text-paper-ink' : 'bg-background text-foreground',
                disabled && 'opacity-60'
              )}
            >
              {isChosen && <Check className="size-4 shrink-0" aria-hidden />}
              {bagsIn} in / {getBagBreakdown(score, bagsIn)?.bagsOn} on
            </button>
          );
        })}
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onChangePoints}
        className="min-h-[44px] shrink-0 text-sm font-semibold underline underline-offset-4"
      >
        Change points
      </button>
    </div>
  );
};

/** What the right side of the team line says about the score so far. */
const scoreNote = (score: number, bagsIn: number | undefined): string => {
  if (!isAmbiguousScore(score)) return `${score} pts`;
  return bagsIn === undefined ? `${score} pts · pick bags` : `${score} pts · ${bagsIn} in`;
};

/**
 * One team's round score, entered where nothing moves.
 *
 * A 3, 4 or 6 can be reached two ways, so it swaps this team's number grid for
 * its two bag choices, in the same box. The other grid and Save Round stay
 * where they are. A question that opened under the grid pushed them down while
 * the scorer was tapping.
 */
export const ScoreGrid: React.FC<ScoreGridProps> = ({
  teamName,
  accent,
  selectedScore,
  selectedBagsIn,
  onSelectScore,
  onSelectBagsIn,
  disabled = false,
}) => {
  const [isChangingPoints, setIsChangingPoints] = useState(false);
  const { markSwap, isRepeat } = useSameSpotGuard();
  const choiceRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  // Only a tap moves the focus. A round brought back after a reload must not.
  const swappedByTap = useRef(false);

  const ambiguousScore =
    selectedScore !== null && isAmbiguousScore(selectedScore) ? selectedScore : null;
  const showsChoice = ambiguousScore !== null && !isChangingPoints;

  useEffect(() => {
    if (!swappedByTap.current) return;
    swappedByTap.current = false;
    // The pressed button is gone. The group itself takes the focus, not one of
    // its buttons: a held Enter key would press that button at once.
    (showsChoice ? choiceRef : gridRef).current?.focus({ preventScroll: true });
  }, [showsChoice]);

  const selectScore = (score: number, event: React.MouseEvent) => {
    if (isRepeat(event)) return;
    if (isAmbiguousScore(score)) {
      markSwap(event);
      swappedByTap.current = true;
    }
    setIsChangingPoints(false);
    onSelectScore(score);
  };

  const selectBagsIn = (bagsIn: number, event: React.MouseEvent) => {
    if (!isRepeat(event)) onSelectBagsIn(bagsIn);
  };

  const changePoints = (event: React.MouseEvent) => {
    if (isRepeat(event)) return;
    markSwap(event);
    swappedByTap.current = true;
    setIsChangingPoints(true);
  };

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs">
        <span className="min-w-0 basis-[min-content] grow font-semibold wrap-break-word">
          {teamName}
        </span>
        {/* As wide as its longest text from the start: a tap must not wrap the name and move the grid. */}
        <span className="ml-auto grid text-right whitespace-nowrap tabular-nums text-muted-foreground *:[grid-area:1/1]">
          <span aria-hidden className="invisible">
            {scoreNote(6, undefined)}
          </span>
          {selectedScore !== null && <span>{scoreNote(selectedScore, selectedBagsIn)}</span>}
        </span>
      </div>

      <div className="relative">
        <ScoreButtons
          ref={gridRef}
          tabIndex={-1}
          aria-hidden={showsChoice}
          // invisible, not removed: it holds the space open.
          className={cn('focus:outline-hidden', showsChoice && 'invisible')}
          teamName={teamName}
          accent={accent}
          selectedScore={selectedScore}
          selectedBagsIn={selectedBagsIn}
          onSelectScore={selectScore}
          disabled={disabled}
        />
        {showsChoice && (
          <BagChoice
            ref={choiceRef}
            teamName={teamName}
            score={ambiguousScore}
            selectedBagsIn={selectedBagsIn}
            disabled={disabled}
            onSelectBagsIn={selectBagsIn}
            onChangePoints={changePoints}
          />
        )}
      </div>
    </div>
  );
};
