import React from 'react';

import { cn } from '@/lib/utils';
import { isAmbiguousScore } from '@/utils/liveScoring/bagBreakdown';

// 11 is intentionally absent — it is unreachable with 4 bags.
const GRID_LAYOUT = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [8, 9, 10, 12],
];

const accentClasses = {
  // -600, not -500: white on -500 was 3.8:1, under the 4.5:1 text needs.
  // There is no dark: twin, so this is the same in every theme.
  blue: 'border-blue-600 bg-blue-600 text-white',
  red: 'border-red-600 bg-red-600 text-white',
};

interface ScoreButtonsProps extends Omit<React.ComponentProps<'div'>, 'children'> {
  teamName: string;
  accent: 'blue' | 'red';
  selectedScore: number | null;
  selectedBagsIn: number | undefined;
  onSelectScore: (score: number, event: React.MouseEvent) => void;
  disabled: boolean;
}

/** The 4 by 3 grid of round scores for one team. */
export const ScoreButtons: React.FC<ScoreButtonsProps> = ({
  teamName,
  accent,
  selectedScore,
  selectedBagsIn,
  onSelectScore,
  disabled,
  className,
  ...rest
}) => (
  <div
    className={cn('grid grid-cols-4 gap-1.5', className)}
    role="group"
    aria-label={`${teamName} round score`}
    {...rest}
  >
    {GRID_LAYOUT.flat().map((score) => {
      const isSelected = selectedScore === score;
      const ambiguous = isAmbiguousScore(score);
      return (
        <button
          key={score}
          type="button"
          disabled={disabled}
          onClick={(event) => onSelectScore(score, event)}
          aria-pressed={isSelected}
          className={cn(
            'paper-score-btn relative min-h-[52px] rounded-md border text-lg font-semibold tabular-nums transition-colors',
            // Room over the number for its mark, and as much under it.
            ambiguous && 'py-2',
            isSelected
              ? accentClasses[accent]
              : 'border-border bg-background hover:bg-muted active:scale-95',
            disabled && 'opacity-60'
          )}
        >
          {score}
          {ambiguous && (
            <span
              className={cn(
                'absolute right-1 top-1 size-1.5 rounded-full bg-amber-500',
                isSelected && selectedBagsIn === undefined && 'animate-pulse'
              )}
              aria-hidden
            />
          )}
        </button>
      );
    })}
  </div>
);
