import { m } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import React, { useMemo, useState } from 'react';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { formatDatelineDate, formatLocalSpokenDay } from '@/utils/dateline';

import { MatchWithTeams } from '../types';
import { groupMatchesByTimeSlot, sortTimeSlots } from '../utils/timeGrouping';
import TimeSlotMatchGroup from './TimeSlotMatchGroup';

interface DateMatchGroupProps {
  date: Date;
  matches: MatchWithTeams[];
  defaultExpanded?: boolean;
  onScoreChange: (index: number, team1Score: number, team2Score: number) => void;
  onGameWinsChange: (index: number, team1GameWins: number, team2GameWins: number) => void;
  onMarkCompleted: (index: number, checked: boolean) => void;
  failedMatches?: string[];
  errorMessages?: Record<string, string>;
  onClearError?: (matchId: string) => void;
  onClearMatch?: (matchId: string) => void;
  onDeleteMatch?: (matchId: string) => void;
  /** True for the night the tool opened on, whose first timeslot starts open. */
  isFirstDateGroup?: boolean;
}

const DateMatchGroup: React.FC<DateMatchGroupProps> = ({
  date,
  matches,
  defaultExpanded = false,
  isFirstDateGroup = false,
  onScoreChange,
  onGameWinsChange,
  onMarkCompleted,
  failedMatches,
  errorMessages,
  onClearError,
  onClearMatch,
  onDeleteMatch,
}) => {
  const [isOpen, setIsOpen] = useState(defaultExpanded);

  // The list can shrink under the same key (the first render after loading can
  // hold every night, then only tonight), so this group can mount closed and
  // later become the open-by-default one. When the default turns true, open the
  // group; never close it here. Set during render, the React pattern for
  // "storing information from previous renders".
  const [prevDefaultExpanded, setPrevDefaultExpanded] = useState(defaultExpanded);
  if (defaultExpanded !== prevDefaultExpanded) {
    setPrevDefaultExpanded(defaultExpanded);
    if (defaultExpanded) setIsOpen(true);
  }

  const formattedDate = formatDatelineDate(date);

  // Group matches by time slot for this date - memoized to avoid recalculation on every render
  const matchesByTimeSlot = useMemo(() => groupMatchesByTimeSlot(matches), [matches]);
  const sortedTimeSlots = useMemo(
    () => sortTimeSlots(Object.keys(matchesByTimeSlot)),
    [matchesByTimeSlot]
  );

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="mb-4 overflow-hidden bg-card">
      <CollapsibleTrigger
        className={cn(
          'flex w-full items-center justify-between p-4 text-left transition-all',
          'hover:bg-accent hover:text-accent-foreground',
          'border-b text-sm font-semibold'
        )}
      >
        {/* Screen readers hear the full date, not the printed short form. */}
        <span>
          <span aria-hidden="true">{formattedDate}</span>
          <span className="sr-only">{formatLocalSpokenDay(date)}</span>
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform duration-200',
            isOpen && 'rotate-180'
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="p-4 space-y-4"
        >
          {sortedTimeSlots.length > 0 ? (
            sortedTimeSlots.map((timeSlot, slotIndex) => (
              <TimeSlotMatchGroup
                key={timeSlot}
                timeSlot={timeSlot}
                matches={matchesByTimeSlot[timeSlot]}
                onScoreChange={onScoreChange}
                onGameWinsChange={onGameWinsChange}
                onMarkCompleted={onMarkCompleted}
                failedMatches={failedMatches}
                errorMessages={errorMessages}
                onClearError={onClearError}
                onClearMatch={onClearMatch}
                onDeleteMatch={onDeleteMatch}
                defaultOpen={matches.length <= 5 || (isFirstDateGroup && slotIndex === 0)}
              />
            ))
          ) : (
            <div className="text-center p-4 text-muted-foreground">
              No matches found for this date.
            </div>
          )}
        </m.div>
      </CollapsibleContent>
    </Collapsible>
  );
};

export default DateMatchGroup;
