import { type Dispatch, type SetStateAction, useEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * What a page was showing, kept for each entry in the browser history. In
 * memory only: a reload starts clean.
 */
const entryMemory = new Map<string, unknown>();

const useSlot = (name: string) => `${useLocation().key}|${name}`;

/**
 * `useState` for a view the reader set (a search, a sort, an open section) that
 * must be there again on Back and Forward. The value belongs to one history
 * entry, so a fresh visit to the same page starts from `initial`. For a view
 * worth sharing by link, use the address instead (`useStandingsSortParam`).
 *
 * `name` must be unique on the page, and name the team or season it is about:
 * the first page of a visit always has the entry key "default".
 */
export const useEntryState = <T>(name: string, initial: T): [T, Dispatch<SetStateAction<T>>] => {
  const slot = useSlot(name);
  const [value, setValue] = useState<T>(() =>
    entryMemory.has(slot) ? (entryMemory.get(slot) as T) : initial
  );
  // Back and Forward between two entries of a page that stays open: each has its own view.
  const [shownSlot, setShownSlot] = useState(slot);
  const isBackOrForward = useNavigationType() === 'POP';
  if (slot !== shownSlot) {
    setShownSlot(slot);
    if (isBackOrForward && entryMemory.has(slot)) setValue(entryMemory.get(slot) as T);
  }
  // Written for the entry the page is on now: a link to a section of the same
  // page, or a tidied address, gives the page a new entry while it stays open.
  useEffect(() => {
    entryMemory.set(slot, value);
  }, [slot, value]);
  return [value, setValue];
};

/** True when the reader came back to this history entry, false on its first visit. */
export const useIsReturnVisit = (name: string): boolean => {
  const slot = useSlot(`visited:${name}`);
  const [isReturn] = useState(() => entryMemory.has(slot));
  useEffect(() => {
    entryMemory.set(slot, true);
  }, [slot]);
  return isReturn;
};

/** Test-only: every test in a file shares the first history entry. */
export const __resetEntryMemoryForTests = () => entryMemory.clear();
