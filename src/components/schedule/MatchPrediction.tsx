import { ChevronDown, ChevronUp } from 'lucide-react';
import React, { useState } from 'react';

import { cn } from '@/lib/utils';
import type { ConfidenceLevel, PredictionResult } from '@/utils/predictions';
import { formatBreakdown } from '@/utils/predictions';

const colorClasses = {
  Low: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  Medium: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  High: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
};

/** Small pill labeling prediction confidence, color-coded for Low/Medium/High. */
const ConfidenceBadge: React.FC<{ level: ConfidenceLevel }> = ({ level }) => {
  return (
    <span
      className={cn(
        'paper-odds-tag text-xs font-semibold px-1.5 py-0.5 rounded-full',
        colorClasses[level]
      )}
    >
      {level}
    </span>
  );
};

interface MatchPredictionProps {
  prediction: PredictionResult;
  team1Name: string;
  team2Name: string;
}

/** Win-probability bar for a matchup, expandable to show the prediction factor breakdown. */
export const MatchPrediction: React.FC<MatchPredictionProps> = ({
  prediction,
  team1Name,
  team2Name,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const { probA, probB, expectedText, confidence, breakdown } = prediction;

  const team1Pct = Math.round(probA * 100);
  const team2Pct = 100 - team1Pct;
  const isCoinFlip = Math.abs(probA - 0.5) < 0.03;

  return (
    <div className="mt-2 pt-2 border-t border-border/30">
      {/* Probability bar */}
      <div className="flex items-center gap-1.5 mb-1">
        <span
          className={cn(
            'paper-odds-num paper-odds-num-a text-xs font-bold tabular-nums w-9 text-right',
            !isCoinFlip && probA > probB
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-muted-foreground'
          )}
        >
          {team1Pct}%
        </span>
        {/* paper-odds*: flat navy / orange bar on quiet paper (src/styles/paper.css). */}
        <div className="paper-odds flex-1 h-2 rounded-full overflow-hidden bg-muted/50 flex">
          <div
            className="paper-odds-a h-full bg-gradient-to-r from-blue-500 to-blue-600 dark:from-blue-400 dark:to-blue-500 transition-all duration-500 rounded-l-full"
            style={{ width: `${team1Pct}%` }}
          />
          <div
            className="paper-odds-b h-full bg-gradient-to-r from-orange-500 to-orange-600 dark:from-orange-400 dark:to-orange-500 transition-all duration-500 rounded-r-full"
            style={{ width: `${team2Pct}%` }}
          />
        </div>
        <span
          className={cn(
            'paper-odds-num paper-odds-num-b text-xs font-bold tabular-nums w-9',
            !isCoinFlip && probB > probA
              ? 'text-orange-700 dark:text-orange-400'
              : 'text-muted-foreground'
          )}
        >
          {team2Pct}%
        </span>
      </div>

      {/* Favored text + confidence + expand */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="hit-area-44 w-full flex items-center justify-center gap-1.5 py-0.5 hover:bg-muted/30 rounded transition-colors"
        aria-expanded={isExpanded}
        aria-label={`Toggle prediction details for ${team1Name} vs ${team2Name}`}
      >
        <span className="text-xs text-muted-foreground">{expectedText}</span>
        <ConfidenceBadge level={confidence} />
        {isExpanded ? (
          <ChevronUp className="size-2.5 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-2.5 text-muted-foreground" />
        )}
      </button>

      {/* Expandable breakdown */}
      {isExpanded && (
        <div className="paper-odds-note mt-1.5 px-2 py-1.5 bg-muted/30 rounded-lg">
          <p className="text-xs text-muted-foreground text-center leading-relaxed">
            {formatBreakdown(breakdown)}
          </p>
          <p className="text-xs text-muted-foreground text-center mt-1 italic">
            Heuristic model: 65% Career + 25% Season + 10% Head-to-Head
          </p>
        </div>
      )}
    </div>
  );
};
