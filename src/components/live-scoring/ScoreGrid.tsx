import React from 'react';

import { getAmbiguousOptions, isAmbiguousScore } from '@/utils/liveScoring/bagBreakdown';

import { ScoreButtons } from './ScoreButtons';

export interface ScoreGridProps {
  teamName: string;
  accent: 'blue' | 'red';
  selectedScore: number | null;
  selectedBagsIn: number | undefined;
  onSelectScore: (score: number) => void;
  onSelectBagsIn: (bagsIn: number) => void;
  disabled?: boolean;
}

/**
 * ScoreMagic-style entry: tap the team's round score; scores 3/4/6 can be
 * reached two ways, so an inline "bags in the hole?" prompt disambiguates.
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
  const needsDisambiguation =
    selectedScore !== null && isAmbiguousScore(selectedScore) && selectedBagsIn === undefined;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold">{teamName}</span>
        {selectedScore !== null && (
          // shrink-0 and nowrap: beside a long team name at 320 px this wrapped
          // to two lines, so the grids dropped 16 px on the first tap.
          <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
            {selectedScore} pts
            {isAmbiguousScore(selectedScore) && selectedBagsIn !== undefined
              ? ` · ${selectedBagsIn} in`
              : ''}
          </span>
        )}
      </div>

      <ScoreButtons
        teamName={teamName}
        accent={accent}
        selectedScore={selectedScore}
        selectedBagsIn={selectedBagsIn}
        onSelectScore={onSelectScore}
        disabled={disabled}
      />

      {needsDisambiguation && (
        <div className="mt-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-2">
          <div className="mb-1.5 text-xs font-medium">
            {selectedScore} points — how many bags in the hole?
          </div>
          <div className="flex gap-1.5">
            {getAmbiguousOptions(selectedScore).map((bagsIn) => (
              <button
                key={bagsIn}
                type="button"
                disabled={disabled}
                onClick={() => onSelectBagsIn(bagsIn)}
                className="min-h-[44px] flex-1 rounded-md border border-amber-500 bg-background text-sm font-semibold hover:bg-amber-500/20"
              >
                {bagsIn} in the hole
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
