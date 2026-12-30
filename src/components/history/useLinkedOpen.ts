import { useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';

import { readOpen, writeOpen } from '@/utils/historyOpenState';

/**
 * Whether a panel of the History page is open. What this tab left open or closed
 * wins (Back from a team page, or a reload). With nothing remembered it is
 * closed, except the panel the address names (`#season-<id>`, `#record-book`):
 * that link asked for it.
 */
export const useLinkedOpen = (
  openKey: string,
  isLinked: boolean
): [boolean, (open: boolean) => void] => {
  const { key } = useLocation();
  const navigationType = useNavigationType();
  const [isOpen, setIsOpen] = useState(() => {
    const leftOpen = readOpen(openKey);
    // Remembered, so Back finds it open even after another season was linked.
    if (leftOpen === undefined && isLinked) writeOpen(openKey, true);
    return leftOpen ?? isLinked;
  });

  // A link pressed on this page (the Record Book) opens it too. The key, not the
  // hash: the same link pressed twice changes only the key. Never on mount.
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    if (isLinked && navigationType !== 'POP') {
      setIsOpen(true);
      writeOpen(openKey, true);
    }
  }

  const setOpen = (open: boolean) => {
    setIsOpen(open);
    writeOpen(openKey, open);
  };
  return [isOpen, setOpen];
};
