import React from 'react';

import { PaperPlacementSeal, type Placement } from '@/components/badges/PaperBadge';
import { cn } from '@/lib/utils';

interface Winner {
  place: number;
  names: string;
}

interface WeekWinners {
  week: number;
  winners: Winner[];
}

interface PastWinnersDisplayProps {
  pastWinners: WeekWinners[];
  className?: string;
}

const PAPER_PLACES: { seal: Placement; label: string }[] = [
  { seal: 'champion', label: '1st place' },
  { seal: 'runner_up', label: '2nd place' },
  { seal: 'third_place', label: '3rd place' },
];

/** Paper: the placement seal (orange, navy, ink) instead of a medal emoji. */
const PaperPlace: React.FC<{ place: number }> = ({ place }) => {
  const mark = PAPER_PLACES[place - 1];
  if (!mark) return <span className="paper-mono text-xs">#{place}</span>;
  return (
    <span className="inline-flex pt-0.5">
      <PaperPlacementSeal placement={mark.seal} className="size-4" />
      <span className="sr-only">{mark.label}</span>
    </span>
  );
};

/** Quiet paper look: ruled rows, a mono week label, plain names. */
const PaperPastWinners: React.FC<PastWinnersDisplayProps> = ({ pastWinners, className }) => (
  <div className={cn('w-full', className)}>
    <div className="paper-mono border-b border-paper-cream/40 pb-1.5 text-xs">Past Winners</div>
    <ul>
      {pastWinners.map((weekData) => (
        <li
          key={weekData.week}
          className="flex gap-3 border-b border-paper-cream/40 py-2 text-sm font-inter"
        >
          <span className="paper-mono w-14 shrink-0 pt-0.5 text-xs">Week {weekData.week}</span>
          {weekData.winners.length > 0 ? (
            <ol className="flex min-w-0 flex-col gap-0.5">
              {weekData.winners.map((winner) => (
                <li key={winner.place} className="flex min-w-0 gap-2">
                  <PaperPlace place={winner.place} />
                  <span className="min-w-0 break-words">{winner.names}</span>
                </li>
              ))}
            </ol>
          ) : (
            <span>TBD</span>
          )}
        </li>
      ))}
    </ul>
  </div>
);

const PastWinnersDisplay: React.FC<PastWinnersDisplayProps> = ({ pastWinners, className }) => {
  if (pastWinners.length === 0) return null;
  return <PaperPastWinners pastWinners={pastWinners} className={className} />;
};

export default PastWinnersDisplay;
