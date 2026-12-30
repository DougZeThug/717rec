import { useEffect, useState } from 'react';

const READER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** True once the reader scrolled, tapped or pressed a key on this page. */
export const useHasReaderMoved = (): boolean => {
  const [hasMoved, setHasMoved] = useState(false);
  useEffect(() => {
    const onInput = (event: Event) => {
      // Enter on the link that led here can still be held down.
      if (event instanceof KeyboardEvent && event.repeat) return;
      setHasMoved(true);
    };
    for (const type of READER_INPUT) window.addEventListener(type, onInput, { passive: true });
    return () => {
      for (const type of READER_INPUT) window.removeEventListener(type, onInput);
    };
  }, []);
  return hasMoved;
};
