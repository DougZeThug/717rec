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
  /** The results lead the card (the night is over): the winning pair prints larger. */
  large?: boolean;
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

/** A week as it prints: names trimmed, blank ones dropped, no week number when it is not one. */
interface PrintedWeek {
  key: number;
  label: string;
  order: number;
  winners: Winner[];
}

/**
 * The saved weeks, newest first. Of two entries with the same number, the later
 * one is newer. A week with no readable number counts as the oldest.
 */
const newestFirst = (pastWinners: WeekWinners[]): PrintedWeek[] =>
  pastWinners
    .map(({ week, winners }, key) => {
      const numbered = Number.isFinite(week);
      return {
        key,
        label: numbered ? `Week ${week}` : '',
        order: numbered ? week : -Infinity,
        winners: (winners ?? [])
          .map(({ place, names }) => ({ place, names: names?.trim() }))
          .filter(({ names }) => names),
      };
    })
    .sort((a, b) => b.order - a.order || b.key - a.key);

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

/** The newest week that has a first place: the pair in poster type, then the other places. */
const LatestWinners: React.FC<{ week: PrintedWeek; pair: Winner; large?: boolean }> = ({
  week,
  pair,
  large,
}) => {
  const others = week.winners.filter((winner) => winner !== pair);
  return (
    <div className="border-b border-paper-cream/40 pb-3">
      <h3 className={LABEL}>{['Latest winners', week.label].filter(Boolean).join(' · ')}</h3>
      <p className="flex gap-2 pt-3">
        <PaperPlace place={pair.place} />
        <span
          className={cn(
            'paper-display min-w-0 break-words leading-none',
            large ? 'text-[36px] md:text-[40px]' : 'text-[28px]'
          )}
        >
          {pair.names}
        </span>
      </p>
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
  className,
}) => {
  if (pastWinners.length === 0) return null;

  const weeks = newestFirst(pastWinners);
  const firstPlace = (week: PrintedWeek) => week.winners.find(({ place }) => place === 1);
  const latest = weeks.find(firstPlace);
  const pair = latest && firstPlace(latest);
  const rest = weeks.filter((week) => week !== latest);

  return (
    <div className={cn('flex w-full flex-col gap-3', className)}>
      {latest && pair && <LatestWinners week={latest} pair={pair} large={large} />}
      {rest.length > 0 && <WeekList title={latest ? 'Other weeks' : 'Past winners'} weeks={rest} />}
    </div>
  );
};

export default PastWinnersDisplay;
