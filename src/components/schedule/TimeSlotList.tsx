import React from 'react';

import { Match } from '@/types';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';
import { groupMatchesByTimeSlot } from '@/utils/timeUtils';

import TimeSlotMatchGroup from './TimeSlotMatchGroup';

export interface TimeSlotListProps {
  matches: Match[];
  onEditMatch?: (match: Match) => void;
  onDeleteMatch?: (matchId: string) => void;
  liveScoredMatchIds?: ReadonlySet<string>;
  /** Live progress of the open matches, by match id. */
  liveProgress?: ReadonlyMap<string, LiveProgress>;
  /** The level of the time headings. */
  heading?: 'h3' | 'h4';
  /** The time group the address names. Only the selected night's list gets one. */
  openSlot?: string | null;
  /** Told when the reader opens or closes a time group, so the address can keep it. */
  onSlotToggle?: (timeSlot: string, open: boolean) => void;
}

const slotTime = (slot: string) => new Date(`1970/01/01 ${slot}`).getTime();

/** One night's matches, grouped by start time. The first group starts open. */
const TimeSlotList: React.FC<TimeSlotListProps> = ({ matches, openSlot = null, ...groupProps }) => {
  const bySlot = groupMatchesByTimeSlot(matches);
  const slots = Object.keys(bySlot).sort((a, b) => slotTime(a) - slotTime(b));

  return (
    <div className="space-y-3 font-inter">
      {slots.map((slot, index) => (
        <TimeSlotMatchGroup
          key={slot}
          timeSlot={slot}
          matches={bySlot[slot]}
          isFirstTimeSlot={index === 0}
          startOpen={slot === openSlot}
          {...groupProps}
        />
      ))}
    </div>
  );
};

export default TimeSlotList;
