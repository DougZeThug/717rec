import { format } from 'date-fns';
import { CalendarX, ChevronDown } from 'lucide-react';
import { useTheme } from 'next-themes';
import React from 'react';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { formatLocalDatelineDay } from '@/utils/dateline';
import { isMatchCompleted } from '@/utils/matchStatus';

import TimeSlotList, { type TimeSlotListProps } from './TimeSlotList';

interface DateMatchGroupProps extends TimeSlotListProps {
  date: Date;
  isCurrentDay: boolean;
  isFirstGroup?: boolean;
}

interface DayTriggerProps {
  date: Date;
  isOpen: boolean;
  isCompleted: boolean;
}

const DayTrigger: React.FC<DayTriggerProps> = ({ date, isOpen, isCompleted }) => {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const formattedDate = format(date, 'EEEE, MMMM d');

  return (
    <h3>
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
    </h3>
  );
};

const NoMatches = () => (
  <div className="col-span-full py-8 text-center">
    <CalendarX className="mx-auto size-12 mb-2 text-muted-foreground/50" />
    <p className="text-muted-foreground">No matches scheduled for this date.</p>
  </div>
);

const DateMatchGroup: React.FC<DateMatchGroupProps> = ({
  date,
  isCurrentDay,
  isFirstGroup = false,
  ...listProps
}) => {
  const { matches } = listProps;
  const [isOpen, setIsOpen] = React.useState(isCurrentDay || isFirstGroup);
  const isCompleted = matches.every(isMatchCompleted);

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="mb-4 overflow-hidden font-inter">
      <DayTrigger date={date} isOpen={isOpen} isCompleted={isCompleted} />
      {/* Radix sets aria-expanded and a valid aria-controls id itself. The
          hand-made id had spaces from the date ("content-Thursday, Nov 5"). */}
      <CollapsibleContent>
        <div className="p-3">
          {matches.length > 0 ? <TimeSlotList {...listProps} heading="h4" /> : <NoMatches />}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};

export default DateMatchGroup;
