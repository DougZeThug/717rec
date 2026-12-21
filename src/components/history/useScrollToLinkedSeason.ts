import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { seasonAnchorId, seasonIdFromHash } from '@/utils/historyLinks';

/**
 * Takes the reader to the season a link named, e.g. a Playoffs row's
 * "Results in History", which points at `/history#season-<id>`.
 *
 * Runs once, after the season cards exist: a refetch must not drag the reader
 * back up the page. It waits two frames, so the page's own route work goes
 * first (ScrollToTop puts the page at the top, RouteFocusManager focuses
 * `<main>` on the next frame); then it scrolls the season's heading into view
 * and moves focus to it, so a keyboard or screen-reader user starts there.
 * It only takes focus from the page itself (the body or `<main>`), never from
 * something the reader chose.
 *
 * The season cards above it load their own numbers and grow after this
 * runs, which pushed the heading back down the page (by about 840 px at
 * 390 px wide). So for a few seconds after the scroll it keeps the heading in
 * place whenever the page changes size, and stops at once when the reader
 * scrolls, taps or presses a key.
 *
 * Back, Forward and a reload (POP) are skipped: the reader's own scroll
 * position and the link they pressed win, as on every other page. The first
 * page the tab opens is also a POP, but it has no earlier position to keep, so
 * a shared link still lands on its season. That entry has the router's
 * "default" key; once a season has been scrolled to, a later Back to the same
 * entry is a return and is skipped.
 */
let landedOnSeason = false;

/** How long the heading is held in place while the cards above it load. */
const SETTLE_MS = 4000;
const READER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Keeps the heading at the top while the page grows; returns the clean-up. */
const holdInPlace = (heading: HTMLElement): (() => void) => {
  const page = heading.closest('main') ?? document.body;
  const observer = new ResizeObserver(() => {
    heading.scrollIntoView({ behavior: 'auto', block: 'start' });
  });
  let timer = 0;
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    for (const type of READER_INPUT) window.removeEventListener(type, stop, true);
  };
  observer.observe(page);
  for (const type of READER_INPUT) {
    window.addEventListener(type, stop, { capture: true, passive: true });
  }
  timer = window.setTimeout(stop, SETTLE_MS);
  return stop;
};

export const useScrollToLinkedSeason = (seasonsReady: boolean): void => {
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();
  const scrollBehavior = useScrollBehavior();
  const done = useRef(false);
  const stopHolding = useRef<(() => void) | null>(null);

  // Leaving the page (or unmounting) lets go of the heading.
  useEffect(() => () => stopHolding.current?.(), []);

  useEffect(() => {
    const firstPage = key === 'default' && !landedOnSeason;
    const returning = navigationType === 'POP' && !firstPage;
    if (done.current || !seasonsReady || returning) return undefined;
    const seasonId = seasonIdFromHash(hash);
    if (!seasonId) return undefined;

    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        const heading = document.getElementById(seasonAnchorId(seasonId));
        if (!heading) return;
        done.current = true;
        landedOnSeason = true;
        heading.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
        const active = document.activeElement;
        if (!active || active === document.body || active.tagName === 'MAIN') {
          heading.focus({ preventScroll: true });
        }
        if (typeof ResizeObserver !== 'undefined') stopHolding.current = holdInPlace(heading);
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash, key, navigationType, scrollBehavior, seasonsReady]);
};
