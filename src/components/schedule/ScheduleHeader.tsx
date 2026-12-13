import { Calendar } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { buttonClasses } from '@/components/ui/button-variants';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { LastUpdated } from '@/components/ui/LastUpdated';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

import DateStrip from './DateStrip';
import ScheduleSearch from './ScheduleSearch';

interface ScheduleHeaderProps {
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  selectedDate?: Date;
  onDateSelect?: (date: Date) => void;
  matchDates?: Set<string>;
  /** The division and "my team" chips, when the page has any to show. */
  filters?: React.ReactNode;
  /** When the matches last arrived, and a way to ask again. Omit to hide both. */
  updatedAt?: number;
  isRefreshing?: boolean;
  onRefresh?: () => void;
}

// The shared calendar draws its month arrows with `absolute` and no anchor, so
// in this pop-up they sit above its top edge instead of beside "November 2026".
// These keys put them on that row. An override replaces the whole class string
// of its key, so each one repeats the shared base from ui/calendar.tsx. That
// file is left alone because other pickers use it. `top-4` is the row's offset
// on a phone, where the months stack with a 1rem gap; from `sm` up there is no
// gap and the row starts at the top. `z-10` keeps the caption row, which is
// drawn later, from covering the arrows. The arrows take the paper outline
// look outside winter, so the keys are built per theme.
const calendarClassNames = (paper: boolean) => {
  const monthArrowClass = buttonClasses({
    variant: 'outline',
    paper,
    className: 'size-7 min-w-[44px] bg-transparent p-0 opacity-50 hover:opacity-100',
  });
  return {
    months: 'relative flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0',
    nav: 'absolute inset-x-0 top-4 z-10 flex h-7 items-center justify-between px-1 sm:top-0',
    button_previous: monthArrowClass,
    button_next: monthArrowClass,
  };
};

const SearchSlot: React.FC<React.ComponentProps<typeof ScheduleSearch>> = (props) => (
  <div className="flex-1">
    <ScheduleSearch {...props} />
  </div>
);

const ScheduleHeader: React.FC<ScheduleHeaderProps> = ({
  searchTerm,
  setSearchTerm,
  selectedDate = new Date(),
  onDateSelect,
  matchDates = new Set(),
  filters,
  updatedAt,
  isRefreshing = false,
  onRefresh,
}) => {
  // Controlled, so a pick can close the pop-up. onOpenChange keeps Escape,
  // an outside press and the trigger button working.
  const [calendarOpen, setCalendarOpen] = React.useState(false);
  // On paper the calendar pop-up keeps its own ink frame and hard edge.
  const paper = !useSeasonalThemeBase().isWinterTheme;

  const handleDateSelect = (date: Date | undefined) => {
    if (date && onDateSelect) {
      onDateSelect(date);
    }
    // Close on any click on a day. Pressing the selected day again hands back
    // undefined, and the pop-up closes then too.
    setCalendarOpen(false);
  };

  return (
    <header className="mt-1 mb-1 font-inter">
      {/* The page carries no title of its own — the date strip is the point of
          it — so the heading is spoken rather than drawn. */}
      <h1 className="sr-only">Schedule</h1>
      <div className="flex flex-col gap-2">
        {/* Date Strip - swipeable horizontal date picker */}
        {onDateSelect && (
          <DateStrip
            selectedDate={selectedDate}
            onDateSelect={onDateSelect}
            matchDates={matchDates}
          />
        )}

        {/* Search + Calendar row */}
        <div className="flex items-center gap-2">
          <SearchSlot value={searchTerm} onChange={setSearchTerm} />
          {onDateSelect && (
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="paper-button shrink-0 size-9"
                  aria-label="Filter schedule by date"
                >
                  <Calendar className="size-4" aria-hidden="true" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className={cn('w-auto p-0', !paper && 'shadow-md border border-border bg-popover')}
                align="end"
              >
                <CalendarComponent
                  mode="single"
                  selected={selectedDate}
                  onSelect={handleDateSelect}
                  className="p-3 pointer-events-auto"
                  classNames={calendarClassNames(paper)}
                />
              </PopoverContent>
            </Popover>
          )}
        </div>

        {filters}

        {onRefresh && updatedAt !== undefined && (
          <LastUpdated updatedAt={updatedAt} isRefreshing={isRefreshing} onRefresh={onRefresh} />
        )}
      </div>
    </header>
  );
};

export default ScheduleHeader;
