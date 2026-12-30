import React from 'react';

import { PaperPlacementSeal, type Placement } from '@/components/badges/PaperBadge';
import { cn } from '@/lib/utils';

import { newestFirst, type PrintedWeek, type WeekWinners, type Winner } from './pastWinners';

interface PastWinnersDisplayProps {
  pastWinners: WeekWinners[];
  /** The results lead the card (the night is over): the winning pair prints larger. */
  large?: boolean;
  /** The card's title names the winning pair already: every week is a plain list. */
  isTold?: boolean;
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

const WinnerList: React.FC<{ winners: Winner[] }> = ({ winners }) => (
  <ol className="flex min-w-0 flex-col gap-0.5">
    {winners.map((winner) => (
      <li key={`${winner.place}-${winner.names}`} className="flex min-w-0 gap-2">
        <PaperPlace place={winner.place} />
        <span className="min-w-0 break-words">{winner.names}</span>
      </li>
    ))}
  </ol>
);

const LABEL = 'paper-mono border-b border-paper-cream/40 pb-1.5 text-xs';

/**
 * The newest week that has a first place: the pair in poster type, then the
 * other places. Two pairs in first place get the same type: nobody lost.
 */
const LatestWinners: React.FC<{ week: PrintedWeek; large?: boolean }> = ({ week, large }) => {
  const first = week.winners.filter(({ place }) => place === 1);
  const others = week.winners.filter(({ place }) => place !== 1);
  return (
    <div className="border-b border-paper-cream/40 pb-3">
      <h3 className={LABEL}>{['Latest winners', week.label].filter(Boolean).join(' · ')}</h3>
      {first.map(({ place, names }) => (
        <p key={names} className="flex gap-2 pt-3">
          <PaperPlace place={place} />
          <span
            className={cn(
              'paper-display min-w-0 break-words leading-none',
              large ? 'text-[36px] md:text-[40px]' : 'text-[28px]'
            )}
          >
            {names}
          </span>
        </p>
      ))}
      {others.length > 0 && (
        <div className="pt-2 text-sm font-inter">
          <WinnerList winners={others} />
        </div>
      )}
    </div>
  );
};

/** Quiet paper: ruled rows, a mono week label, plain names. */
const WeekList: React.FC<{ title: string; weeks: PrintedWeek[] }> = ({ title, weeks }) => (
  <div>
    <h3 className={LABEL}>{title}</h3>
    <ul>
      {weeks.map(({ key, label, winners }) => (
        <li key={key} className="flex gap-3 border-b border-paper-cream/40 py-2 text-sm font-inter">
          <span className="paper-mono w-14 shrink-0 pt-0.5 text-xs">{label}</span>
          {winners.length > 0 ? <WinnerList winners={winners} /> : <span>TBD</span>}
        </li>
      ))}
    </ul>
  </div>
);

const PastWinnersDisplay: React.FC<PastWinnersDisplayProps> = ({
  pastWinners,
  large,
  isTold,
  className,
}) => {
  if (pastWinners.length === 0) return null;

  const weeks = newestFirst(pastWinners);
  const latest = isTold
    ? undefined
    : weeks.find(({ winners }) => winners.some(({ place }) => place === 1));
  const rest = weeks.filter((week) => week !== latest);

  return (
    <div className={cn('flex w-full flex-col gap-3', className)}>
      {latest && <LatestWinners week={latest} large={large} />}
      {rest.length > 0 && <WeekList title={latest ? 'Other weeks' : 'Past winners'} weeks={rest} />}
    </div>
  );
};

export default PastWinnersDisplay;
