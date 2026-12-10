import { Medal } from 'lucide-react';
import React from 'react';

import { PaperPlacementSeal, type Placement } from '@/components/badges/PaperBadge';
import { SeasonalIcon } from '@/components/ui/seasonal-icon';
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
  shouldApplyWinter: boolean;
}

const placeEmojis = ['🥇', '🥈', '🥉'];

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
const PaperPastWinners: React.FC<{ pastWinners: WeekWinners[] }> = ({ pastWinners }) => (
  <div className="w-full">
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

const PastWinnersDisplay: React.FC<PastWinnersDisplayProps> = ({
  pastWinners,
  shouldApplyWinter,
}) => {
  if (pastWinners.length === 0) return null;
  if (!shouldApplyWinter) return <PaperPastWinners pastWinners={pastWinners} />;

  return (
    <div className="w-full space-y-2">
      <div className="flex items-center justify-center md:justify-start gap-2">
        <SeasonalIcon
          defaultIcon={Medal}
          winterGlyph="frozen-trophy"
          size={16}
          className={cn('size-4', shouldApplyWinter ? 'text-amber-300' : 'text-amber-300')}
        />
        <span className="font-bebas uppercase tracking-wide text-sm">Past Winners</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {pastWinners.map((weekData) => (
          <div
            key={weekData.week}
            className={cn(
              'backdrop-blur-xs rounded-lg p-2 border',
              shouldApplyWinter
                ? 'bg-cyan-500/10 border-cyan-400/10'
                : 'bg-white/10 border-white/10'
            )}
          >
            <div
              className={cn(
                'text-xs font-bebas uppercase tracking-wide text-center mb-1',
                shouldApplyWinter ? 'text-cyan-200/70' : 'text-white'
              )}
            >
              Week {weekData.week}
            </div>
            {weekData.winners.length > 0 ? (
              <div className="space-y-0.5 text-xs font-inter">
                {weekData.winners.map((winner) => (
                  <div
                    key={winner.place}
                    className="flex items-center gap-1 justify-center md:justify-start"
                  >
                    <span>{placeEmojis[winner.place - 1] || `#${winner.place}`}</span>
                    <span>{winner.names}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div
                className={cn(
                  'flex items-center justify-center h-10 text-xs font-inter',
                  shouldApplyWinter ? 'text-cyan-300/50' : 'text-white/90'
                )}
              >
                TBD
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default PastWinnersDisplay;
