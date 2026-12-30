import React from 'react';

import { cn } from '@/lib/utils';
import type { Match } from '@/types';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';
import { isMatchOpenForScoring } from '@/utils/matchStatus';

/**
 * How a team gets its board. League night has no check-in: the league notes who
 * is there and tells teams their boards all through the night (Doug,
 * 2026-12-29). The app stores no board, so it says who does.
 */
export const BoardNote: React.FC<{
  /** Holds the line's place while the card loads: same height, unseen and unread. */
  placeholder?: boolean;
}> = ({ placeholder = false }) => (
  <p
    className={cn(
      // Above the tickets on a short screen, where the tab bar covers their end.
      'short:order-first short:py-1 border-t border-paper-ink px-3 py-2 text-xs text-paper-ink dark:border-paper-cream/60 dark:text-paper-cream',
      placeholder && 'invisible'
    )}
  >
    <strong>Board:</strong> the league tells you at Marion Court.
  </p>
);

/**
 * Said once under the tickets (over them on a short screen: its parent is a flex column), while at least one of them is still to play. A
 * match with its games decided is played: it only waits for an admin.
 */
export const BoardLine: React.FC<{
  matches: Match[];
  liveProgress: ReadonlyMap<string, LiveProgress>;
}> = ({ matches, liveProgress }) =>
  matches.some(
    (match) => isMatchOpenForScoring(match) && !liveProgress.get(match.id)?.isDecided
  ) ? (
    <BoardNote />
  ) : null;
