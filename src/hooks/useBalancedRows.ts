import { type CSSProperties, useLayoutEffect, useState } from 'react';

/**
 * Even rows for a centred, wrapping row of equal items (a team's seals).
 *
 * A plain flex-wrap fills each line first: eight seals on a 320px phone came
 * out 6 + 2, and 7 + 1 at 390px. This measures the room the row's parent
 * gives it and caps the row's width so the items split evenly: 4 + 4 for
 * eight, 3 + 3 + 3 for nine on two short lines, and so on. When every item
 * fits on one line, nothing is capped.
 *
 * Returns a ref for the row and the style to put on it. The ref is a callback
 * ref, so a row that unmounts and comes back is measured again. The first
 * measure happens before paint; with no layout (jsdom) the style stays empty.
 */
export function useBalancedRows<T extends HTMLElement>(count: number) {
  const [row, ref] = useState<T | null>(null);
  const [maxWidth, setMaxWidth] = useState<number | null>(null);

  useLayoutEffect(() => {
    const parent = row?.parentElement;
    if (!row || !parent) return undefined;

    const measure = () => {
      const item = row.firstElementChild as HTMLElement | null;
      const room = parent.clientWidth;
      const itemWidth = item?.offsetWidth ?? 0;
      if (!item || room === 0 || itemWidth === 0 || count < 2) {
        setMaxWidth(null);
        return;
      }
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const perLine = Math.max(1, Math.floor((room + gap) / (itemWidth + gap)));
      if (count <= perLine) {
        setMaxWidth(null);
        return;
      }
      const lines = Math.ceil(count / perLine);
      const even = Math.ceil(count / lines);
      // +1: rounding in the browser must not push the last item of a line down.
      setMaxWidth(even * itemWidth + (even - 1) * gap + 1);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [row, count]);

  const style: CSSProperties | undefined = maxWidth === null ? undefined : { maxWidth };
  return { ref, style };
}
