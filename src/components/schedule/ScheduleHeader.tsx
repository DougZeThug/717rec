import { format } from 'date-fns';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import React from 'react';
import { labelDayButton } from 'react-day-picker';

import { buttonClasses } from '@/components/ui/button-variants';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { LastUpdated } from '@/components/ui/LastUpdated';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { formatSpokenDay } from '@/utils/dateline';
import { leagueDayDate } from '@/utils/leagueNight';
import { leagueNightLabel, nightsBeside, shortNight } from '@/utils/schedule/leagueNights';

interface ScheduleHeaderProps {
  /** The night on screen, 'yyyy-MM-dd'. Null until the page knows which one it opens on. */
  nightKey: string | null;
  onDateSelect: (date: Date) => void;
  /** The date, for a control far below it that opens another night. */
  dateRef?: React.Ref<HTMLHeadingElement>;
  /** Every night with matches or posted timeslots, oldest first. */
  nights: string[];
  /** True until those have loaded, or when a read failed: the band then says no label. */
  nightsUnsure?: boolean;
  /** The active season's first day. The arrows stop there; the calendar does not. */
  seasonStart?: string | null;
  /** Between seasons: the first day of the next one, while nothing is posted for it. */
  opener?: string | null;
  /** When the matches last arrived, and a way to ask again. */
  updatedAt: number;
  isRefreshing: boolean;
  onRefresh: () => void;
  /** The last refresh failed; the matches on screen are the last that loaded. */
  refreshFailed?: boolean;
}

// The shared calendar draws its month arrows with `absolute` and no anchor, so
// in this pop-up they sit above its top edge instead of beside "November 2026".
// These keys put them on that row. An override replaces the whole class string
// of its key, so each one repeats the shared base from ui/calendar.tsx. That
// file is left alone because other pickers use it. `top-4` is the row's offset
// on a phone, where the months stack with a 1rem gap; from `sm` up there is no
// gap and the row starts at the top. `z-10` keeps the caption row, which is
// drawn later, from covering the arrows. The arrows take the paper outline
// look.
const calendarClassNames = () => {
  const monthArrowClass = buttonClasses({
    variant: 'outline',
    className: 'size-7 min-w-[44px] bg-transparent p-0 opacity-50 hover:opacity-100',
  });
  return {
    months: 'relative flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0',
    nav: 'absolute inset-x-0 top-4 z-10 flex h-7 items-center justify-between px-1 sm:top-0',
    button_previous: monthArrowClass,
    button_next: monthArrowClass,
  };
};

// A dot under each night the page knows about.
const LEAGUE_NIGHT_DOT = {
  leagueNight:
    'after:pointer-events-none after:absolute after:bottom-1 after:left-1/2 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-current',
};

const calendarLabels: React.ComponentProps<typeof CalendarComponent>['labels'] = {
  labelDayButton: (date, modifiers, ...rest) =>
    `${labelDayButton(date, modifiers, ...rest)}${modifiers.leagueNight ? ', league night' : ''}`,
};

// Cream on the navy band, in both themes. `.paper-button` is for paper ground.
const BAND_FOCUS =
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-3px] focus-visible:outline-paper-cream focus-visible:ring-0 focus-visible:ring-offset-0';
const BAND_BUTTON = `flex min-h-11 min-w-11 items-center justify-center text-paper-cream hover:bg-white/10 hover:text-paper-cream ${BAND_FOCUS}`;

interface NightArrowProps {
  label: string;
  target?: string;
  onDateSelect: (date: Date) => void;
  children: React.ReactNode;
}

// aria-disabled at an end, not disabled: the focus stays on the arrow there.
const NightArrow: React.FC<NightArrowProps> = ({ label, target, onDateSelect, children }) => (
  <button
    type="button"
    aria-label={target ? `${label}, ${formatSpokenDay(target)}` : label}
    aria-disabled={!target}
    onClick={() => target && onDateSelect(leagueDayDate(target))}
    className={cn(
      BAND_BUTTON,
      // px: at large text a wider arrow would take the room of the date.
      'min-w-[44px] shrink-0 aria-disabled:cursor-default aria-disabled:opacity-40'
    )}
  >
    {children}
  </button>
);

type NightDateProps = Pick<
  ScheduleHeaderProps,
  'nightKey' | 'nights' | 'seasonStart' | 'opener' | 'onDateSelect' | 'dateRef'
>;

/** "THU 12.17", or "THU JAN 7" for the day the next season starts. */
const printedNight = (nightKey: string, opener?: string | null): string => {
  const date = leagueDayDate(nightKey);
  return nightKey === opener ? format(date, 'EEE MMM d').toUpperCase() : shortNight(date);
};

/** The date in large type, with an arrow to the league night on each side of it. */
const NightDate: React.FC<NightDateProps> = ({
  nightKey,
  nights,
  seasonStart,
  opener,
  onDateSelect,
  dateRef,
}) => {
  const { previous, next } = nightKey
    ? nightsBeside(
        nightKey,
        // The way back from an old night to the day the next season starts.
        opener ? [...nights, opener] : nights,
        seasonStart?.slice(0, 10)
      )
    : {};

  return (
    <div className="-ml-3.5 flex items-center">
      <NightArrow label="Previous league night" target={previous} onDateSelect={onDateSelect}>
        <ChevronLeft className="size-6" aria-hidden="true" />
      </NightArrow>
      {/* scroll-mt: scrolled to, the label over the date stays in view. vw: the date stays
          on one line between its arrows at any text size, so its space is known before it is. */}
      <h2
        ref={dateRef}
        tabIndex={-1}
        className="paper-display scroll-mt-24 text-[min(2.125rem,16.5vw)] leading-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-paper-cream min-[360px]:text-[min(2.5rem,17.5vw)] md:text-[3.25rem]"
      >
        {nightKey ? (
          <>
            <span aria-hidden="true">{printedNight(nightKey, opener)}</span>
            <span className="sr-only">{formatSpokenDay(nightKey)}</span>
          </>
        ) : (
          // The space of a date, so nothing moves when it comes.
          <span className="invisible">THU 00.00</span>
        )}
      </h2>
      <NightArrow label="Next league night" target={next} onDateSelect={onDateSelect}>
        <ChevronRight className="size-6" aria-hidden="true" />
      </NightArrow>
    </div>
  );
};

const ChangeDate: React.FC<Pick<ScheduleHeaderProps, 'nightKey' | 'nights' | 'onDateSelect'>> = ({
  nightKey,
  nights,
  onDateSelect,
}) => {
  // Controlled, so a pick can close the pop-up. onOpenChange keeps Escape,
  // an outside press and the trigger button working.
  const [open, setOpen] = React.useState(false);
  const selected = nightKey ? leagueDayDate(nightKey) : undefined;

  const handleSelect = (date: Date | undefined) => {
    if (date) onDateSelect(date);
    // Close on any click on a day. Pressing the selected day again hands back
    // undefined, and the pop-up closes then too.
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={cn(
          BAND_BUTTON,
          'paper-mono shrink-0 gap-1.5 border border-paper-cream/60 px-2.5 text-xs'
        )}
      >
        Change date
        <ChevronDown className="size-4" aria-hidden="true" />
      </PopoverTrigger>
      {/* The calendar pop-up keeps its own ink frame and hard edge (paper look). */}
      <PopoverContent aria-label="Change date" className="w-auto p-0" align="end">
        <CalendarComponent
          mode="single"
          selected={selected}
          defaultMonth={selected}
          onSelect={handleSelect}
          className="p-3 pointer-events-auto"
          classNames={calendarClassNames()}
          modifiers={{ leagueNight: nights.map(leagueDayDate) }}
          modifiersClassNames={LEAGUE_NIGHT_DOT}
          labels={calendarLabels}
        />
      </PopoverContent>
    </Popover>
  );
};

/**
 * The night band: which league night is on screen, and the ways to another one.
 * Below 768px it reaches both screen edges: -mx-3 and sm:-mx-7 undo the page
 * padding (PageLayout) and the frame's (pageFrame.ts) together.
 */
const ScheduleHeader: React.FC<ScheduleHeaderProps> = ({
  nightKey,
  onDateSelect,
  dateRef,
  nights,
  nightsUnsure = false,
  seasonStart,
  opener,
  updatedAt,
  isRefreshing,
  onRefresh,
  refreshFailed = false,
}) => {
  const nightLabel = !nightKey || nightsUnsure ? '' : leagueNightLabel(nightKey, nights);
  const label = nightKey && nightKey === opener ? 'Next season starts at Marion Court' : nightLabel;
  const spokenDay = nightKey ? formatSpokenDay(nightKey) : '';

  return (
    <header className="paper-band bg-cornhole-navy -mx-3 flex flex-col gap-0.5 px-3 py-2.5 font-inter sm:-mx-7 md:mx-0 md:px-5 md:py-4">
      <h1 className="sr-only">Schedule</h1>
      {/* In the page from the start, so another night is read out. */}
      <span role="status" className="sr-only">
        {label ? `${label}, ${spokenDay}` : spokenDay}
      </span>
      {/* Large text puts the button under the label. The label has its width and its line
          also while it is empty, so the button does not move when it comes. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="paper-mono min-h-4 grow basis-36 text-xs">{label}</p>
        <ChangeDate nightKey={nightKey} nights={nights} onDateSelect={onDateSelect} />
      </div>
      {/* Wraps: the failed-refresh line takes a row of its own, and large text may. */}
      <div className="flex flex-wrap items-center justify-between">
        <NightDate
          nightKey={nightKey}
          nights={nights}
          seasonStart={seasonStart}
          opener={opener}
          onDateSelect={onDateSelect}
          dateRef={dateRef}
        />
        <LastUpdated
          updatedAt={updatedAt}
          isRefreshing={isRefreshing}
          onRefresh={onRefresh}
          refreshFailed={refreshFailed}
          // No transition: with reduced motion on, every element has a very short
          // one, and this line would wrap for a frame or two when it appears.
          className={cn(
            'text-paper-cream transition-none',
            refreshFailed
              ? 'basis-full justify-between'
              : // As narrow as "Updated" over the time, so it stays on this row beside
                // any date. It takes the space that is left, and one line where that fits.
                '-mr-3 grow basis-[min-content] text-right'
          )}
          buttonClassName={cn('hover:bg-white/10 hover:text-paper-cream', BAND_FOCUS)}
        />
      </div>
    </header>
  );
};

export default ScheduleHeader;
