import { useEffect, useState } from 'react';

import type { Match } from '@/types';
import { nextOverdueBoundary } from '@/utils/myMatchNight';

/**
 * Longest single wait. Far under the setTimeout limit (about 24.8 days), and
 * short enough that a phone that slept through the boundary catches up soon.
 */
export const MAX_OVERDUE_CLOCK_WAIT_MS = 6 * 60 * 60 * 1000;

/**
 * "Now" for overdue checks, kept in state so a page left open re-renders when a
 * match crosses the 16-hour overdue line (see nextOverdueBoundary).
 *
 * One timer waits for the next boundary (at most MAX_OVERDUE_CLOCK_WAIT_MS),
 * then reads the clock and sets the next timer. The timer is cleared on
 * unmount and replaced when the matches change the next boundary.
 */
export const useOverdueClock = (
  matches: Match[],
  // The home card also wakes when a finished night's results window ends
  // (nextMyMatchCardBoundary). Module-level functions only, so it is stable.
  nextBoundary: (matches: Match[], now: Date) => Date | null = nextOverdueBoundary
): Date => {
  const [now, setNow] = useState(() => new Date());
  const boundaryMs = nextBoundary(matches, now)?.getTime() ?? null;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (boundaryMs !== null) {
      // Date.now(), not `now`: new matches can bring a boundary that has already
      // passed since `now` was read, and that one must fire at once.
      const wait = Math.min(Math.max(0, boundaryMs - Date.now()) + 1, MAX_OVERDUE_CLOCK_WAIT_MS);
      timer = setTimeout(() => setNow(new Date()), wait);
    }
    return () => clearTimeout(timer);
    // `now` is a dependency so a capped wait that ends before the boundary
    // still sets a new timer.
  }, [boundaryMs, now]);

  return now;
};
