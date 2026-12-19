import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Whether the element is at least `minWidth` CSS pixels wide.
 *
 * Screen-width breakpoints say how wide the window is, not how much room a
 * card has inside the page padding. A table that needs 858px gets about 672px
 * at a 768px window, so a breakpoint cannot decide for it; this measures the
 * element itself and follows it when it resizes.
 *
 * The first measure happens before the browser paints, so the reader never
 * sees the wrong layout. Until the element is laid out (width 0: jsdom, or a
 * hidden panel) it reports `true`, the wide layout.
 */
export function useFitsWidth<T extends HTMLElement>(minWidth: number) {
  const ref = useRef<T>(null);
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => {
      const width = el.clientWidth;
      setFits(width === 0 || width >= minWidth);
    };
    check();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', check);
      return () => window.removeEventListener('resize', check);
    }
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [minWidth]);

  return { ref, fits };
}
