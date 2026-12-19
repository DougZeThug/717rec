import { format } from 'date-fns';
import { CalendarX, ChevronDown } from 'lucide-react';
import { useTheme } from 'next-themes';
import React from 'react';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { Match } from '@/types';
import { formatLocalDatelineDay } from '@/utils/dateline';
import { isMatchCompleted } from '@/utils/matchStatus';
import { groupMatchesByTimeSlot } from '@/utils/timeUtils';

import TimeSlotMatchGroup from './TimeSlotMatchGroup';

interface DateMatchGroupProps {
  date: Date;
  matches: Match[];
  isCurrentDay: boolean;
  isFirstGroup?: boolean;
  onEditMatch?: (match: Match) => void;
  onDeleteMatch?: (matchId: string) => void;
  liveScoredMatchIds?: ReadonlySet<string>;
  /** The time group the address names. Only the selected night's group gets one. */
  openSlot?: string | null;
  /** Told when the reader opens or closes a time group, so the address can keep it. */
  onSlotToggle?: (timeSlot: string, open: boolean) => void;
}

const DateMatchGroup: React.FC<DateMatchGroupProps> = ({
  date,
  matches,
  isCurrentDay,
  isFirstGroup = false,
  onEditMatch,
  onDeleteMatch,
  liveScoredMatchIds,
  openSlot = null,
  onSlotToggle,
}) => {
  const [isOpen, setIsOpen] = React.useState(isCurrentDay || isFirstGroup);
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';

  const formattedDate = format(date, 'EEEE, MMMM d');
  const isCompleted = matches.every(isMatchCompleted);

  // Group matches by time slot
  const matchesByTimeSlot = groupMatchesByTimeSlot(matches);
  // Sort time slots chronologically
  const sortedTimeSlots = Object.keys(matchesByTimeSlot).sort((a, b) => {
    const timeA = new Date(`1970/01/01 ${a}`).getTime();
    const timeB = new Date(`1970/01/01 ${b}`).getTime();
    return timeA - timeB;
  });

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="mb-4 overflow-hidden font-inter">
      <CollapsibleTrigger
        className={cn(
          'paper-label flex w-full items-center justify-between p-3 text-left font-semibold text-sm rounded-lg transition-all',
          isLight
            ? 'bg-gray-50 text-gray-700 shadow-xs border-b border-gray-200'
            : 'bg-gray-800 text-white border-gray-700',
          // Completed days keep their green tint on the paper page.
          !isCompleted && 'paper-clear',
          isCompleted
            ? isLight
              ? 'bg-green-50/50 border-green-100'
              : 'bg-green-900/20 border-green-800/30'
            : ''
        )}
      >
        {/* Quiet paper prints the day as a mono dateline ("THU 12.10.26"). Screen
            readers still hear the full date. */}
        <span className="paper-mono tabular-nums">
          <span aria-hidden="true">{formatLocalDatelineDay(date)}</span>
          <span className="sr-only">{formattedDate}</span>
        </span>
        <ChevronDown
          className={cn(
            'size-4 transition-transform duration-200',
            isOpen ? 'transform rotate-180' : ''
          )}
        />
      </CollapsibleTrigger>
      {/* Radix sets aria-expanded and a valid aria-controls id itself. The
          hand-made id had spaces from the date ("content-Thursday, Nov 5"). */}
      <CollapsibleContent>
        <div className="p-3 space-y-3">
          {sortedTimeSlots.length > 0 ? (
            sortedTimeSlots.map((timeSlot, index) => (
              <TimeSlotMatchGroup
                key={timeSlot}
                timeSlot={timeSlot}
                matches={matchesByTimeSlot[timeSlot]}
                onEditMatch={onEditMatch}
                onDeleteMatch={onDeleteMatch}
                isFirstTimeSlot={index === 0 && isOpen}
                liveScoredMatchIds={liveScoredMatchIds}
                startOpen={timeSlot === openSlot}
                onSlotToggle={onSlotToggle}
              />
            ))
          ) : (
            <div className="col-span-full py-8 text-center">
              <CalendarX className="mx-auto size-12 mb-2 text-muted-foreground/50" />
              <p className="text-muted-foreground">No matches scheduled for this date.</p>
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};

export default DateMatchGroup;
