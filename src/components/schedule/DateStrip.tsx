import { addDays, differenceInCalendarDays, format, isSameDay, startOfDay } from 'date-fns';
import React, { useEffect, useRef } from 'react';

import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { cn } from '@/lib/utils';
import { leagueDayDate, leagueTodayKey } from '@/utils/leagueNight';

const DAYS_BEFORE_TODAY = 3;
const DAYS_AFTER_TODAY = 10;
/** Cap on how far the strip stretches before it re-centres on the selection. */
const MAX_STRIP_DAYS = 45;

interface DateStripProps {
  selectedDate: Date;
  onDateSelect: (date: Date) => void;
  matchDates: Set<string>;
}

const DateStrip: React.FC<DateStripProps> = ({ selectedDate, onDateSelect, matchDates }) => {
  const scrollBehavior = useScrollBehavior();
  const selectedRef = useRef<HTMLButtonElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  // 14 days around today: past 3 days + today + next 10. The window stretches to
  // include the selected date, because the page can open on the last night that
  // was played, which may be further back than three days. Without this the
  // selected day would simply not be in the strip. See UX audit SC-01.
  //
  // Each chip is local midnight on a league day. "Today" is today in league
  // time (America/New_York), so a phone in Tokyo on Friday morning still marks
  // Thursday while Thursday's night is being played.
  const todayKey = leagueTodayKey();
  const dates = React.useMemo(() => {
    const todayChip = leagueDayDate(todayKey);
    const selected = startOfDay(selectedDate);

    let start = addDays(todayChip, -DAYS_BEFORE_TODAY);
    let end = addDays(todayChip, DAYS_AFTER_TODAY);

    if (selected < start) start = selected;
    if (selected > end) end = selected;

    // A date picked months away must not render hundreds of buttons; centre the
    // usual window on it instead.
    if (differenceInCalendarDays(end, start) > MAX_STRIP_DAYS) {
      start = addDays(selected, -DAYS_BEFORE_TODAY);
      end = addDays(selected, DAYS_AFTER_TODAY);
    }

    const result: Date[] = [];
    for (let day = start; day <= end; day = addDays(day, 1)) {
      result.push(day);
    }
    return result;
  }, [selectedDate, todayKey]);

  // Centre the selected chip by scrolling the strip sideways, and only the
  // strip. `scrollIntoView` also scrolled the page to bring the strip into
  // view, so coming Back to a Schedule scrolled down the page pulled it up to
  // the top and fought the restored scroll position.
  useEffect(() => {
    if (selectedRef.current) {
      const element = selectedRef.current;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const strip = stripRef.current;
          if (!strip) return;
          const left = element.offsetLeft - (strip.clientWidth - element.offsetWidth) / 2;
          strip.scrollTo({ left: Math.max(0, left), behavior: scrollBehavior });
        });
      });
    }
  }, [scrollBehavior, selectedDate]);

  const hasMatchesOnDate = (date: Date): boolean => {
    const dateStr = format(date, 'yyyy-MM-dd');
    return matchDates.has(dateStr);
  };

  return (
    // A native scroll box, not Radix ScrollArea: ScrollArea with both scrollbars
    // mounted loops forever under React 19.3 ("Maximum update depth exceeded").
    // Room for the focus ring (2px) and its offset (2px), and for the 5% growth
    // of the selected chip, which the scroll box would otherwise clip. The side
    // room is 6px on each side. The left side is padding. Right padding does not
    // count in the scroll width of a row that overflows, so the row ends with an
    // empty 2px item (after:) that sits 4px (the gap) from the last chip. The
    // vertical padding is given back by -my-0.5, so nothing around the strip
    // moves. The box keeps its width, so no part of a chip next to the edge shows.
    <div
      ref={stripRef}
      className="relative w-full -my-0.5 overflow-x-auto whitespace-nowrap [scrollbar-width:thin]"
    >
      <div className="flex gap-1 px-1.5 py-1.5 after:w-0.5 after:shrink-0">
        {dates.map((date) => {
          const isSelected = isSameDay(date, selectedDate);
          const isTodayDate = format(date, 'yyyy-MM-dd') === todayKey;
          const hasMatches = hasMatchesOnDate(date);
          // The 1st of a month and the selected day show the month ("NOV") in
          // place of the weekday, so the strip always tells which month it is.
          const showMonth = isSelected || date.getDate() === 1;

          return (
            <button
              type="button"
              key={date.toISOString()}
              ref={isSelected ? selectedRef : null}
              onClick={() => onDateSelect(date)}
              data-selected={isSelected}
              className={cn(
                'paper-day',
                // min-h-16: a chip with no match dot is as tall as one with it.
                'flex flex-col items-center px-3 py-1.5 rounded-xl min-w-[50px] min-h-16 transition-all duration-200',
                'ring-offset-background hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                isSelected &&
                  'bg-primary text-primary-foreground shadow-lg shadow-primary/30 scale-105',
                isTodayDate && !isSelected && 'ring-1 ring-primary/60',
                !isSelected && 'bg-card'
              )}
            >
              <span
                className={cn(
                  'text-xs font-semibold uppercase tracking-wider',
                  isSelected ? 'text-primary-foreground' : 'text-muted-foreground'
                )}
              >
                {format(date, showMonth ? 'MMM' : 'EEE')}
              </span>
              <span
                className={cn(
                  'font-black tabular-nums',
                  isSelected ? 'text-xl text-primary-foreground' : 'text-lg text-foreground'
                )}
              >
                {format(date, 'd')}
              </span>
              {hasMatches && (
                <div
                  className={cn(
                    'size-1.5 rounded-full mt-0.5',
                    isSelected ? 'bg-primary-foreground' : 'bg-orange-500'
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default DateStrip;
