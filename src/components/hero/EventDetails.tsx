import { m } from 'framer-motion';
import { Clock, DollarSign, Trophy } from 'lucide-react';
import React from 'react';

import { SeasonalIcon } from '@/components/ui/seasonal-icon';
import { cn } from '@/lib/utils';

interface EventDetailsProps {
  checkInTimeStr: string;
  startTimeStr: string;
  buyIn: string;
  payouts: string;
  shouldApplyWinter: boolean;
}

const formatTime = (isoString: string) => {
  if (!isoString) return 'TBD';
  const date = new Date(isoString);
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
    // "EDT"/"EST": event times are always Lancaster time, wherever you are.
    timeZoneName: 'short',
  });
};

/** Winter look (unchanged). */
const WinterEventDetails: React.FC<EventDetailsProps> = ({
  checkInTimeStr,
  startTimeStr,
  buyIn,
  payouts,
  shouldApplyWinter,
}) => {
  const tileClasses = cn(
    'flex flex-col items-center gap-0.5 backdrop-blur-xs rounded-lg p-2 md:p-3 border transition-all',
    shouldApplyWinter
      ? 'bg-gradient-to-br from-cyan-500/15 to-cyan-500/5 border-cyan-400/20 hover:border-cyan-400/40'
      : 'bg-gradient-to-br from-white/15 to-white/5 border-white/20 hover:border-white/40'
  );

  const labelClasses = cn(
    'text-xs font-bebas uppercase tracking-wide',
    shouldApplyWinter ? 'text-cyan-200/80' : 'text-white'
  );

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3 w-full">
      <m.div whileHover={{ scale: 1.03 }} className={tileClasses}>
        <Clock
          className={cn(
            'size-4 md:size-5',
            shouldApplyWinter ? 'text-cyan-300' : 'text-yellow-300'
          )}
        />
        <span className={labelClasses}>Check-in</span>
        <span className="text-base md:text-lg font-bebas tabular-nums">
          {formatTime(checkInTimeStr)}
        </span>
      </m.div>

      <m.div whileHover={{ scale: 1.03 }} className={tileClasses}>
        <Clock
          className={cn(
            'size-4 md:size-5',
            shouldApplyWinter ? 'text-emerald-300' : 'text-white/80'
          )}
        />
        <span className={labelClasses}>Start</span>
        <span className="text-base md:text-lg font-bebas tabular-nums">
          {formatTime(startTimeStr)}
        </span>
      </m.div>

      <m.div whileHover={{ scale: 1.03 }} className={tileClasses}>
        <DollarSign
          className={cn(
            'size-4 md:size-5',
            shouldApplyWinter ? 'text-emerald-300' : 'text-white/80'
          )}
        />
        <span className={labelClasses}>Buy-in</span>
        <span className="text-base md:text-lg font-bebas">{buyIn}</span>
      </m.div>

      <m.div whileHover={{ scale: 1.03 }} className={tileClasses}>
        <SeasonalIcon
          defaultIcon={Trophy}
          winterGlyph="frozen-trophy"
          size={20}
          className={cn(
            'size-4 md:size-5',
            shouldApplyWinter ? 'text-amber-300' : 'text-amber-300'
          )}
        />
        <span className={labelClasses}>Payouts</span>
        <span className="text-base md:text-lg font-bebas">{payouts}</span>
      </m.div>
    </div>
  );
};

/** Quiet paper look: a ruled table of four cells, mono labels, big condensed values. */
const PaperEventDetails: React.FC<Omit<EventDetailsProps, 'shouldApplyWinter'>> = ({
  checkInTimeStr,
  startTimeStr,
  buyIn,
  payouts,
}) => {
  const cells = [
    { label: 'Check-in', value: formatTime(checkInTimeStr) },
    { label: 'Start', value: formatTime(startTimeStr) },
    { label: 'Buy-in', value: buyIn },
    { label: 'Payouts', value: payouts },
  ];
  return (
    // Each cell draws its right and bottom rule; the grid draws the top and left.
    <dl className="grid w-full grid-cols-2 border-t border-l border-paper-cream/40 md:grid-cols-4">
      {cells.map(({ label, value }) => (
        <div
          key={label}
          className="flex flex-col gap-1.5 border-r border-b border-paper-cream/40 p-3"
        >
          <dt className="paper-mono text-xs">{label}</dt>
          <dd className="paper-display text-[28px] tabular-nums md:text-[34px]">{value}</dd>
        </div>
      ))}
    </dl>
  );
};

const EventDetails: React.FC<EventDetailsProps> = (props) =>
  props.shouldApplyWinter ? <WinterEventDetails {...props} /> : <PaperEventDetails {...props} />;

export default EventDetails;
