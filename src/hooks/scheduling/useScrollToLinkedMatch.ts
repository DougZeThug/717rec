import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';

/**
 * Scrolls to the match a link named, e.g. Home's "my match" row, which points
 * at `/schedule?date=…#match-<id>`.
 *
 * Runs once, after the cards exist: a refetch must not drag the reader back up
 * the page. It does not pick the tab or the night: the page opens the linked
 * match's night, and useScheduleTabs the tab that holds it (Upcoming while it
 * has no score). When the card is still not on
 * screen — an unknown id, or the reader changed tab or night — it does nothing.
 *
 * It looks again when the open tab or the night changes. The page picks both
 * after the matches load, and only their cards are in the page, so the card
 * may only appear on that swap. A tab panel that has just opened draws its
 * cards one commit later (Radix Presence mounts them in a layout effect), so
 * a card that is not there yet gets one more look on the next frame.
 */
export const useScrollToLinkedMatch = (
  matchesLoading: boolean,
  /** The tab and night on screen: the card may only appear when one of them changes. */
  view: string,
  /** False when the reader is coming Back to this entry: their own scroll position wins. */
  enabled = true
): void => {
  const arrivalHash = useLocation().hash;
  const scrollBehavior = useScrollBehavior();
  const hasScrolled = useRef(false);

  useEffect(() => {
    if (!enabled || hasScrolled.current || matchesLoading) return undefined;
    if (!arrivalHash.startsWith('#match-')) return undefined;

    const scrollToCard = () => {
      const card = document.getElementById(`match-${arrivalHash.slice('#match-'.length)}`);
      if (!card) return false;

      hasScrolled.current = true;
      card.scrollIntoView({ behavior: scrollBehavior, block: 'center' });
      return true;
    };

    if (scrollToCard()) return undefined;
    const frame = requestAnimationFrame(scrollToCard);
    return () => cancelAnimationFrame(frame);
  }, [arrivalHash, matchesLoading, scrollBehavior, view, enabled]);
};
