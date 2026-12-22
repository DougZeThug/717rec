import { format, isSameDay } from 'date-fns';
import { AnimatePresence, m, PanInfo } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import React, { useEffect } from 'react';

import { animatedStart } from '@/lib/motionFeaturesLoaded';
import { cn } from '@/lib/utils';
import { Match } from '@/types';
import { leagueTodayKey } from '@/utils/leagueNight';

import DateMatchGroup from './DateMatchGroup';

interface DateGroup {
  date: Date;
  matches: Match[];
}

// Past this many nights the dots no longer fit beside Previous and Next on a
// 360 px phone, so a season of 19 weeks pushed "Next" off the screen. Above it
// the row shows "3 of 19" instead.
const MAX_DOTS = 9;

interface SwipeableDateGroupsProps {
  groupedMatches: DateGroup[];
  selectedDate: Date;
  onEditMatch?: (match: Match) => void;
  onDeleteMatch?: (matchId: string) => void;
  activeIndex: number;
  onIndexChange: (index: number) => void;
  liveScoredMatchIds?: ReadonlySet<string>;
  /** The time group the address names; only the selected night's group uses it. */
  openSlot?: string | null;
  onSlotToggle?: (timeSlot: string, open: boolean) => void;
}

interface SwipeableGroupPanelProps {
  group: DateGroup;
  index: number;
  selectedDate: Date;
  onEditMatch?: (match: Match) => void;
  onDeleteMatch?: (matchId: string) => void;
  liveScoredMatchIds?: ReadonlySet<string>;
  openSlot?: string | null;
  onSlotToggle?: (timeSlot: string, open: boolean) => void;
  onDragEnd: (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => void;
}

// The animated, draggable card for the date group on screen
const SwipeableGroupPanel: React.FC<SwipeableGroupPanelProps> = ({
  group,
  index,
  selectedDate,
  onEditMatch,
  onDeleteMatch,
  liveScoredMatchIds,
  openSlot = null,
  onSlotToggle,
  onDragEnd,
}) => (
  <div className="overflow-hidden touch-pan-y">
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        key={index}
        initial={animatedStart({ opacity: 0, x: 50 })}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -50 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.2}
        onDragEnd={onDragEnd}
        className="cursor-grab active:cursor-grabbing"
      >
        <DateMatchGroup
          date={group.date}
          matches={group.matches}
          isCurrentDay={
            format(group.date, 'yyyy-MM-dd') === leagueTodayKey() ||
            isSameDay(group.date, selectedDate)
          }
          // The carousel shows one date at a time, so the date on screen is the
          // first group the reader sees. Opening only index 0 left every later
          // date as a closed header over a blank screen.
          isFirstGroup
          onEditMatch={onEditMatch}
          onDeleteMatch={onDeleteMatch}
          liveScoredMatchIds={liveScoredMatchIds}
          // Only the selected night keeps a time group in the address.
          openSlot={isSameDay(group.date, selectedDate) ? openSlot : null}
          onSlotToggle={isSameDay(group.date, selectedDate) ? onSlotToggle : undefined}
        />
      </m.div>
    </AnimatePresence>
  </div>
);

const SwipeableDateGroups: React.FC<SwipeableDateGroupsProps> = ({
  groupedMatches,
  selectedDate,
  onEditMatch,
  onDeleteMatch,
  activeIndex,
  onIndexChange,
  liveScoredMatchIds,
  openSlot = null,
  onSlotToggle,
}) => {
  // Reset index when it goes out of bounds (e.g., after filtering or tab change)
  useEffect(() => {
    if (groupedMatches.length > 0 && activeIndex >= groupedMatches.length) {
      onIndexChange(groupedMatches.length - 1);
    }
  }, [activeIndex, groupedMatches.length, onIndexChange]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const threshold = 50;
    const velocity = info.velocity.x;
    const offset = info.offset.x;

    if (offset < -threshold || velocity < -500) {
      // Swiped left - go to next
      if (activeIndex < groupedMatches.length - 1) {
        onIndexChange(activeIndex + 1);
      }
    } else if (offset > threshold || velocity > 500) {
      // Swiped right - go to previous
      if (activeIndex > 0) {
        onIndexChange(activeIndex - 1);
      }
    }
  };

  if (groupedMatches.length === 0) {
    return null;
  }

  // Defensive safe index calculation (prevents crash before effect runs)
  const safeIndex = Math.min(Math.max(0, activeIndex), groupedMatches.length - 1);
  const currentGroup = groupedMatches[safeIndex];
  const canGoPrev = safeIndex > 0;
  const canGoNext = safeIndex < groupedMatches.length - 1;

  return (
    <div className="relative">
      {/* Navigation indicators */}
      <div className="flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={() => canGoPrev && onIndexChange(activeIndex - 1)}
          disabled={!canGoPrev}
          // The word is hidden on a phone, which also hides it from a screen reader.
          aria-label="Previous date"
          className={cn(
            'flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-all',
            'min-h-[44px] min-w-[44px]', // Touch target
            'scroll-mt-16', // Keyboard focus lands below the sticky tab bar
            canGoPrev
              ? 'text-primary-text hover:bg-primary/10 active:scale-95'
              : 'text-muted-foreground/50 cursor-not-allowed'
          )}
        >
          <ChevronLeft className="size-5" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        {groupedMatches.length > MAX_DOTS ? (
          <span role="status" className="text-sm text-muted-foreground tabular-nums">
            {`${safeIndex + 1} of ${groupedMatches.length}`}
          </span>
        ) : (
          <div className="flex items-center">
            {groupedMatches.map((group, idx) => (
              // The button is the 44px tap area; the span inside is the visible dot.
              <button
                type="button"
                key={group.date.toISOString()}
                onClick={() => onIndexChange(idx)}
                aria-label={`Go to ${format(group.date, 'EEE, MMM d')}`}
                aria-current={idx === safeIndex ? 'true' : undefined}
                className="group flex min-h-11 min-w-6 scroll-mt-16 items-center justify-center"
              >
                <span
                  className={cn(
                    'size-2.5 rounded-full transition-all',
                    idx === safeIndex
                      ? 'bg-primary scale-125'
                      : 'bg-muted-foreground/30 group-hover:bg-muted-foreground/50'
                  )}
                />
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => canGoNext && onIndexChange(activeIndex + 1)}
          disabled={!canGoNext}
          aria-label="Next date"
          className={cn(
            'flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-all',
            'min-h-[44px] min-w-[44px]', // Touch target
            'scroll-mt-16', // Keyboard focus lands below the sticky tab bar
            canGoNext
              ? 'text-primary-text hover:bg-primary/10 active:scale-95'
              : 'text-muted-foreground/50 cursor-not-allowed'
          )}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="size-5" />
        </button>
      </div>

      {/* Swipeable content with peek indicators */}
      <div className="relative">
        {/* Left peek indicator */}
        {canGoPrev && (
          <div className="absolute left-0 top-0 bottom-0 w-4 bg-gradient-to-r from-muted/50 to-transparent z-10 pointer-events-none sm:hidden" />
        )}

        <SwipeableGroupPanel
          group={currentGroup}
          index={safeIndex}
          selectedDate={selectedDate}
          onEditMatch={onEditMatch}
          onDeleteMatch={onDeleteMatch}
          liveScoredMatchIds={liveScoredMatchIds}
          openSlot={openSlot}
          onSlotToggle={onSlotToggle}
          onDragEnd={handleDragEnd}
        />

        {/* Right peek indicator */}
        {canGoNext && (
          <div className="absolute right-0 top-0 bottom-0 w-4 bg-gradient-to-l from-muted/50 to-transparent z-10 pointer-events-none sm:hidden" />
        )}
      </div>

      {/* Swipe hint for mobile - enhanced visibility */}
      <p className="text-center text-xs text-muted-foreground mt-3 sm:hidden">
        ← Swipe to see more dates →
      </p>
    </div>
  );
};

export default SwipeableDateGroups;
