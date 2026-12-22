import { ListFilter } from 'lucide-react';
import React, { useRef } from 'react';

import { buttonClasses } from '@/components/ui/button-variants';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { DivisionOption } from '@/utils/schedule/matchFilters';

import { ScheduleFilters } from './ScheduleFilters';
import ScheduleSearch from './ScheduleSearch';
import { echoSearch } from './searchEcho';

const TABS = [
  ['timeslots', 'Timeslots'],
  ['upcoming', 'Upcoming'],
  ['completed', 'Completed'],
];

interface ScheduleToolbarProps extends React.ComponentProps<typeof ScheduleFilters> {
  activeTab: string;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  /** The division and My team that really narrow the lists (useScheduleFiltering). */
  selectedDivision: DivisionOption | null;
  isMyTeamOn: boolean;
  /** Clears the search text, the division and My team. */
  onClear: () => void;
}

/** Search and the chips, behind one button. */
const FilterPopover: React.FC<
  Omit<ScheduleToolbarProps, 'onClear'> & {
    count: number;
    buttonRef: React.RefObject<HTMLButtonElement | null>;
  }
> = ({
  activeTab,
  searchTerm,
  onSearchChange,
  count,
  buttonRef,
  selectedDivision: _division,
  isMyTeamOn: _isMyTeamOn,
  ...filters
}) => (
  <Popover>
    <PopoverTrigger
      ref={buttonRef}
      aria-label={count > 0 ? `Search and filter, ${count} on` : 'Search and filter'}
      className={buttonClasses({
        variant: 'outline',
        size: 'icon',
        className: 'relative ml-auto shrink-0 text-xs md:w-auto md:px-4',
      })}
    >
      <ListFilter className="md:hidden" aria-hidden="true" />
      <span className="hidden md:inline">Search and filter</span>
      {count > 0 && (
        <span className="absolute -right-1 -top-1 min-w-5 border border-paper-ink bg-paper-orange px-1 leading-4 text-paper-ink">
          {count}
        </span>
      )}
    </PopoverTrigger>
    {/* `paper-ground`: the field and the chips take their look from it, and a
        pop-up is drawn outside the page's own. */}
    <PopoverContent
      align="end"
      aria-label="Search and filter"
      className="paper-ground flex w-80 max-w-[calc(100vw-1rem)] flex-col gap-3 p-3"
      // The pop-up takes the focus, not the field: a phone would open its keyboard.
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        (event.currentTarget as HTMLElement).focus();
      }}
    >
      <ScheduleSearch value={searchTerm} onChange={onSearchChange} />
      {activeTab === 'timeslots' && (
        <p className="text-xs">Search works on Upcoming and Completed only.</p>
      )}
      <ScheduleFilters {...filters} />
    </PopoverContent>
  </Popover>
);

/**
 * The sticky row of the Schedule: the three tabs and the one filter button.
 * Under it, not sticky, one line that says what narrows the list. The loaded
 * page and its skeleton draw this same row, so nothing jumps between them. It
 * reads the Tabs context of whichever holds it.
 */
const ScheduleToolbar: React.FC<ScheduleToolbarProps> = ({ onClear, ...props }) => {
  const filterButton = useRef<HTMLButtonElement>(null);
  const { activeTab, searchTerm, selectedDivision, isMyTeamOn } = props;
  const search = echoSearch(searchTerm);
  const chips = [selectedDivision?.label, isMyTeamOn && 'My team'].filter(Boolean);
  const count = chips.length + (search ? 1 : 0);
  // The search does nothing on Timeslots, so the line does not claim it there.
  const isTimeslots = activeTab === 'timeslots';
  const shown = search && !isTimeslots ? [...chips, `"${search}"`] : chips;
  // A search or My team lists the whole season there, not the night in the band.
  const isEveryNight = !isTimeslots && (Boolean(search) || isMyTeamOn);

  return (
    <>
      <div className="paper-tabbar sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 bg-background px-1 py-2">
        <TabsList className="min-w-0 max-w-full flex-auto flex-wrap font-inter md:flex-none">
          {TABS.map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="flex-auto px-1 text-sm md:px-6 md:text-base"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <FilterPopover {...props} count={count} buttonRef={filterButton} />
      </div>
      {count > 0 && (
        <div className="flex items-center justify-between gap-2 px-1 text-sm">
          <p className="min-w-0 break-words">
            {shown.length > 0
              ? `Showing${isEveryNight ? ' all nights' : ''}: ${shown.join(', ')}`
              : 'Search does not change Timeslots.'}
          </p>
          <button
            type="button"
            onClick={() => {
              onClear();
              // This button goes away with the line, so the focus moves to a place that stays.
              filterButton.current?.focus();
            }}
            className="paper-mono min-h-11 min-w-11 px-2 text-xs underline underline-offset-4"
          >
            Clear
          </button>
        </div>
      )}
    </>
  );
};

export default ScheduleToolbar;
