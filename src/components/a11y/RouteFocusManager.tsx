import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

import { readEntryNote, writeEntryNote } from '@/utils/historyEntry';

interface RouteFocusManagerProps {
  /** Ref to the page's `<main>` element that should receive focus on navigation. */
  mainRef: React.RefObject<HTMLElement | null>;
}

/** The link a reader pressed to leave a page: enough to find it again on Back. */
interface PressedLink {
  href: string;
  /** Its place among the links with the same address (a logo and a name can share one). */
  index: number;
  /**
   * The id of the control to focus in its place: the link was in a dialog that
   * is closed on Back, so the button that opened the dialog stands in for it
   * (`data-return-to` on the dialog).
   */
  returnTo: string | null;
}

/** The press is also noted on its own history entry, so Back finds it after a reload. */
const PRESSED_NOTE = 'pressedLink';

const readPressedNote = (): PressedLink | undefined => {
  const note = readEntryNote(PRESSED_NOTE);
  // Only this file writes it.
  return note ? (note as PressedLink) : undefined;
};

/**
 * On an entry that no link press led to (search, say). The page before it can
 * still hold the note of an older press, and Back from here must not use it.
 */
const NO_LINK_NOTE = 'cameWithoutLink';

/** How long Back keeps looking for the pressed link while the page draws its data. */
const RESTORE_TRY_MS = 100;
const RESTORE_MAX_TRIES = 30;

interface PendingFocus {
  frame?: number;
  timer?: number;
}

const cancelPendingFocus = (work: PendingFocus) => {
  if (work.frame !== undefined) window.cancelAnimationFrame(work.frame);
  if (work.timer !== undefined) window.clearTimeout(work.timer);
  work.frame = undefined;
  work.timer = undefined;
};

/**
 * The current entry's key in the browser history. React Router writes it to
 * `history.state.key` the moment it navigates, before React draws the page.
 * Undefined in a memory router, which never touches the browser history.
 */
const historyEntryKey = (): string | undefined => {
  const key = readEntryNote('key');
  return typeof key === 'string' ? key : undefined;
};

const linksTo = (href: string) =>
  Array.from(document.querySelectorAll('a[href]')).filter(
    (link) => link.getAttribute('href') === href
  );

const findPressed = ({ href, index, returnTo }: PressedLink) => {
  if (returnTo) return document.getElementById(returnTo);
  const matches = linksTo(href);
  return matches[index] ?? matches[0];
};

/**
 * Moves keyboard/screen-reader focus to the page's main landmark after client
 * side route changes. This deliberately focuses `<main>` instead of page `<h1>`
 * so the next Tab lands inside page content without adding focus styles to
 * headings across routes. Initial page load is skipped so the browser keeps its
 * normal focus behavior.
 *
 * On Back and Forward (POP) it hands focus back to the link the reader pressed
 * to leave that page, once the page has drawn it again: a team on the Schedule,
 * say. Without this, focus fell to the top of the document, and a keyboard or
 * screen-reader user had to find their place in the list again. It only does
 * so while nothing else has focus, and never scrolls, so the page's own scroll
 * restoration keeps the say over where the page sits.
 */
export const RouteFocusManager: React.FC<RouteFocusManagerProps> = ({ mainRef }) => {
  const { pathname, key } = useLocation();
  const navigationType = useNavigationType();
  const lastFocusedPath = useRef(pathname);
  const currentKey = useRef(key);
  // History entry key -> the link pressed to leave that entry.
  const pressedLinks = useRef(new Map<string, PressedLink>());
  // `key` is the entry the router last drew; `entryKey` is the entry's key in
  // the browser history at the press. They differ when a page tidied its
  // address (a `replace`, with a new key) and the press came before the router
  // drew it. Back returns to `entryKey`, so the press is filed under it.
  const lastPress = useRef<{ key: string; entryKey: string; link: PressedLink } | null>(null);
  // Focus work waiting on the next frame or on the page drawing its links.
  // Only a new page or unmount cancels it: a page that tidies its address
  // (a `replace` with a new key) must not.
  const pending = useRef<PendingFocus>({});
  const cameWithoutLink = useRef(readEntryNote(NO_LINK_NOTE) === true);

  // Note each plain link press with the entry it was made on. Capture phase,
  // so it runs before the router's own click handler starts the navigation. A
  // click covers a mouse, a tap and Enter on a focused link.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      const href = link?.getAttribute('href');
      if (!link || !href || link.getAttribute('target') === '_blank') return;
      const pressed: PressedLink = {
        href,
        index: linksTo(href).indexOf(link),
        returnTo: link.closest('[data-return-to]')?.getAttribute('data-return-to') ?? null,
      };
      lastPress.current = {
        key: currentKey.current,
        entryKey: historyEntryKey() ?? currentKey.current,
        link: pressed,
      };
      // Not for a link that only changes this page's address: no Back gives focus to it.
      const isLeaving = new URL(href, window.location.href).pathname !== lastFocusedPath.current;
      if (isLeaving) writeEntryNote(PRESSED_NOTE, pressed);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    const work = pending.current;
    return () => cancelPendingFocus(work);
  }, []);

  useEffect(() => {
    const leftKey = currentKey.current;
    currentKey.current = key;
    // A page that tidies its address drops the notes of its entry.
    if (navigationType === 'REPLACE' && cameWithoutLink.current) writeEntryNote(NO_LINK_NOTE, true);
    if (lastFocusedPath.current === pathname) return;
    lastFocusedPath.current = pathname;

    const work = pending.current;
    cancelPendingFocus(work);
    // The press belongs to the entry being left when either key names it: the
    // router can draw the tidied entry between the press and this effect.
    const press = lastPress.current;
    const hasPress = press && (press.key === leftKey || press.entryKey === leftKey);
    if (hasPress) pressedLinks.current.set(press.entryKey, press.link);
    if (navigationType === 'PUSH') {
      cameWithoutLink.current = !hasPress;
      if (!hasPress) {
        pressedLinks.current.delete(leftKey);
        writeEntryNote(NO_LINK_NOTE, true);
      }
    }
    lastPress.current = null;

    if (navigationType !== 'POP') {
      work.frame = window.requestAnimationFrame(() => {
        // The page opened with a dialog on top, and the focus is in it already.
        if (document.activeElement?.closest('[role="dialog"][data-state="open"]')) return;
        mainRef.current?.focus({ preventScroll: true });
      });
      return;
    }

    const isNoteOld = cameWithoutLink.current;
    cameWithoutLink.current = readEntryNote(NO_LINK_NOTE) === true;
    const pressed = pressedLinks.current.get(key) ?? (isNoteOld ? undefined : readPressedNote());
    if (!pressed) return;
    let tries = 0;
    const restore = () => {
      work.timer = undefined;
      // The reader (or the page) has put focus somewhere: leave it there.
      // `data-holds-focus`: a dialog that opened with the page keeps it for the link.
      const active = document.activeElement;
      const isUnclaimed =
        !active ||
        active === document.body ||
        active === mainRef.current ||
        // The browser's own move: Back to an address that names a part of the
        // page gives focus to that part, after this has run once.
        `#${active.id}` === window.location.hash ||
        active.hasAttribute('data-holds-focus');
      if (!isUnclaimed) return;
      const target = findPressed(pressed);
      if (target instanceof HTMLElement) {
        target.focus({ preventScroll: true });
        if (!window.location.hash) return;
      }
      tries += 1;
      if (tries < RESTORE_MAX_TRIES) work.timer = window.setTimeout(restore, RESTORE_TRY_MS);
    };
    restore();
  }, [mainRef, navigationType, pathname, key]);

  return null;
};
