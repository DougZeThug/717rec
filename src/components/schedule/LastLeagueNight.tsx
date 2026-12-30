import { format } from 'date-fns';
import React from 'react';

import { leagueDayDate } from '@/utils/leagueNight';
import { leagueNightLabel } from '@/utils/schedule/leagueNights';

interface LastLeagueNightProps {
  /** The last known night, 'yyyy-MM-dd'. Null: none is known, and nothing shows. */
  nightKey: string | null;
  /** Every known night, oldest first. */
  nights: string[];
  /** Opens that night on this page. */
  onOpen: (date: Date) => void;
}

/**
 * The night before the break, on the page of the next season's first day. It
 * prints no old time: those show on their own night, one tap away, so nobody
 * takes them for the times of the day in the band.
 */
const LastLeagueNight: React.FC<LastLeagueNightProps> = ({ nightKey, nights, onOpen }) => {
  if (!nightKey) return null;
  const date = leagueDayDate(nightKey);
  return (
    <section className="px-4">
      <h3 className="text-base font-semibold">
        {/* "Last league night", or "Tonight" on the evening the playoffs end. */}
        {leagueNightLabel(nightKey, nights)} · {format(date, 'MMM d')}
      </h3>
      <button
        type="button"
        onClick={() => onOpen(date)}
        className="min-h-11 text-sm font-semibold underline underline-offset-4"
      >
        See {format(date, 'MMMM d')} timeslots
      </button>
    </section>
  );
};

export default LastLeagueNight;
