import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { readEntryNote, writeEntryNote } from '@/utils/historyEntry';
import { linkedPartFromHash, RECORD_BOOK_ID } from '@/utils/historyLinks';

/**
 * Takes the reader to the season a link named, e.g. a Playoffs row's
 * "Results in History", which points at `/history#season-<id>`.
 *
 * `/history#record-book` lands on the Record Book's button in the same way, and
 * `/insights#rivalries` on that heading of the offseason edition.
 *
 * Runs once per arrival (per history entry), after the season cards exist: a
 * refetch must not drag the reader back up the page. A Record Book link on
 * this same page is a new arrival too. It waits two frames, so the page's own
 * route work goes first (ScrollToTop puts the page at the top,
 * RouteFocusManager focuses `<main>` on the next frame); then it scrolls the
 * season's heading into view and moves focus to it, so a keyboard or
 * screen-reader user starts there. It only takes focus from the page itself
 * (the body or `<main>`) or from the link that was pressed, never from
 * something else the reader chose.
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
 * "default" key; once a season has been scrolled to, the entry says so, and a
 * later Back to it, or a reload of it, is a return and is skipped.
 */
const LANDED = 'landed';

/**
 * Is this arrival on /history a return (Back, Forward or a reload onto an
 * entry this visit made)? The tab's first page is a POP too, with the
 * router's "default" key. It is a fresh arrival until a season has been
 * scrolled to on it, and a return after that, also when it is loaded again.
 */
export const isReturnToHistory = (
  key: string,
  navigationType: ReturnType<typeof useNavigationType>
): boolean => navigationType === 'POP' && !(key === 'default' && !readEntryNote(LANDED));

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

/** Where the reader was on this page when they pressed a link to a season on it. */
interface ReturnSpot {
  y: number;
  link: HTMLAnchorElement | null;
}

const jumpTo = (top: number) => {
  try {
    window.scrollTo({ top, left: 0, behavior: 'instant' });
  } catch {
    window.scrollTo(0, top);
  }
};

export const useScrollToLinkedSeason = (seasonsReady: boolean): void => {
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();
  const scrollBehavior = useScrollBehavior();
  // The history entry already taken to its season: one arrival, one scroll.
  const handledKey = useRef<string | null>(null);
  const stopHolding = useRef<(() => void) | null>(null);
  // A link on this page (the Record Book) moves within the page, so the page's
  // own scroll restore, which runs when a page opens, never sees its Back.
  // The entry it was pressed on -> where the reader was and the link pressed.
  const lastKey = useRef<string | null>(null);
  const returnSpots = useRef(new Map<string, ReturnSpot>());
  // The link last clicked. Safari (WebKit) does not focus a link on a click,
  // so the focused element cannot always say which link was pressed.
  const clickedLink = useRef<HTMLAnchorElement | null>(null);

  // Leaving the page (or unmounting) lets go of the heading.
  useEffect(() => () => stopHolding.current?.(), []);

  // Capture phase, so it runs before the router starts the navigation.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      clickedLink.current = link instanceof HTMLAnchorElement ? link : null;
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    const previousKey = lastKey.current;
    lastKey.current = key;
    if (!seasonsReady) {
      lastKey.current = previousKey;
      return undefined;
    }

    // Back (or Forward) to an entry of this page that a season link left:
    // put the reader where they were, on the link they pressed.
    const spot = navigationType === 'POP' ? returnSpots.current.get(key) : undefined;
    if (spot && previousKey !== null && previousKey !== key) {
      stopHolding.current?.();
      const frame = window.requestAnimationFrame(() => {
        jumpTo(spot.y);
        const active = document.activeElement;
        if (
          spot.link?.isConnected &&
          (!active || active === document.body || active.tagName !== 'A')
        ) {
          spot.link.focus({ preventScroll: true });
        }
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (handledKey.current === key) return undefined;
    const partId = linkedPartFromHash(hash);
    if (!partId) return undefined;
    if (isReturnToHistory(key, navigationType)) {
      if (partId !== RECORD_BOOK_ID) return undefined;
      // A reload gives the Record Book its focus again, and the scroll stays the
      // reader's own. On Back, RouteFocusManager moves it on to the pressed link.
      const frame = window.requestAnimationFrame(() => {
        handledKey.current = key;
        const active = document.activeElement;
        if (active && active !== document.body && active.tagName !== 'MAIN') return;
        document.getElementById(partId)?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(frame);
    }

    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        const heading = document.getElementById(partId);
        if (!heading) return;
        handledKey.current = key;
        writeEntryNote(LANDED, true);
        stopHolding.current?.();
        const active = document.activeElement;
        const clicked = clickedLink.current;
        clickedLink.current = null;
        const pressedLink =
          [active, clicked].find(
            (el): el is HTMLAnchorElement =>
              el instanceof HTMLAnchorElement &&
              el.isConnected &&
              Boolean(el.getAttribute('href')?.endsWith(hash))
          ) ?? null;
        // Pressed on this page (the page did not change): remember the way back.
        if (previousKey !== null && previousKey !== key) {
          returnSpots.current.set(previousKey, { y: window.scrollY, link: pressedLink });
        }
        heading.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
        if (!active || active === document.body || active.tagName === 'MAIN' || pressedLink) {
          heading.focus({ preventScroll: true });
        }
        if (typeof ResizeObserver !== 'undefined') stopHolding.current = holdInPlace(heading);
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash, key, navigationType, scrollBehavior, seasonsReady]);
};
