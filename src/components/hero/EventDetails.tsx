import React from 'react';

import { PaperStamp } from '@/components/ui/PaperStamp';

interface EventDetailsProps {
  checkInTimeStr: string;
  startTimeStr: string;
  buyIn: string;
  payouts: string;
  /**
   * One small line of label-value pairs, for a night that is over: the
   * results lead, and the old times and buy-in stay readable below them.
   */
  compact?: boolean;
}

const formatTime = (isoString: string) => {
  const date = new Date(isoString);
  // A time that cannot be read is not known yet, the same as no time: never
  // "Invalid Date".
  if (!isoString || Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
    // "EDT"/"EST": event times are always Lancaster time, wherever you are.
    timeZoneName: 'short',
  });
};

/** Quiet paper look: four open columns under one rule, mono labels, big condensed values. */
const EventDetails: React.FC<EventDetailsProps> = ({
  checkInTimeStr,
  startTimeStr,
  buyIn,
  payouts,
  compact = false,
}) => {
  const cells = [
    { label: 'Check-in', value: formatTime(checkInTimeStr) },
    { label: 'Start', value: formatTime(startTimeStr) },
    { label: 'Buy-in', value: buyIn },
    { label: 'Payouts', value: payouts },
  ];
  if (compact) {
    return (
      // Full cream ink, only smaller: a faded cream on the orange card would
      // fall under 4.5:1. No rule on top: the results above end with one.
      <dl className="paper-mono flex w-full flex-wrap gap-x-4 gap-y-1 pt-1 text-xs">
        {cells.map(({ label, value }) => (
          <div key={label} className="flex gap-1.5">
            <dt>{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    // One rule on top, no box per cell, so the card does not read as a grid of boxes.
    // Two columns until xl (1280px): in four, a 768px tablet gave each time
    // about 90px and "6:30 PM EST" stacked on three lines (two up to 1024px).
    <dl className="grid w-full grid-cols-2 gap-x-3 border-t border-paper-cream/40 xl:grid-cols-4">
      {cells.map(({ label, value }) => (
        <div key={label} className="flex flex-col gap-1.5 py-3">
          <dt className="paper-mono flex min-h-5 items-center gap-2 text-xs">
            {/* Check-in is the time players must not miss: it gets a stamp. */}
            {label === 'Check-in' && (
              <PaperStamp icon="clock" rotate={4} size={14} className="text-paper-cream" />
            )}
            {label}
          </dt>
          <dd className="paper-display text-[28px] tabular-nums md:text-[34px]">{value}</dd>
        </div>
      ))}
    </dl>
  );
};

export default EventDetails;
