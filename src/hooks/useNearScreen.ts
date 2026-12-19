import { type RefObject, useEffect, useState } from 'react';

/**
 * True once the element is within `margin` of the screen, then stays true.
 *
 * The browser's own `loading="lazy"` picks its distance by itself, and on a
 * phone it fetched all 51 Standings logos at once (the whole list is within
 * its reach). This waits until a logo is about one screen away. With no
 * IntersectionObserver (very old browsers) it is true at once.
 */
export function useNearScreen(
  ref: RefObject<Element | null>,
  enabled: boolean,
  margin = '600px'
): boolean {
  const [near, setNear] = useState(() => !enabled || typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (near) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: `${margin} 0px` }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near, ref, margin]);

  return near;
}
