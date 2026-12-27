import type React from 'react';
import { useCallback, useMemo, useRef } from 'react';

/** Longer than a double tap, shorter than reading two choices and picking one. */
const REPEAT_MS = 600;
/** About half a finger. */
const REPEAT_PX = 24;

/**
 * Tells a double tap from a choice when a tap swaps what is under the finger.
 *
 * The first tap replaces the score grid with the two bag choices, so the second
 * half of a double tap would land on one of them. A tap in the same spot just
 * after a swap is dropped; a tap anywhere else counts at once.
 */
export function useSameSpotGuard() {
  const swap = useRef<{ x: number; y: number; at: number } | null>(null);

  /** Call with the tap that is about to swap the controls. */
  const markSwap = useCallback((event: React.MouseEvent) => {
    swap.current = { x: event.clientX, y: event.clientY, at: event.timeStamp };
  }, []);

  /** True for a tap that is only the tail of the one that swapped them. */
  const isRepeat = useCallback((event: React.MouseEvent) => {
    const last = swap.current;
    return (
      last !== null &&
      // 0 is a key press, not a tap. The moved focus covers a held key.
      event.detail !== 0 &&
      event.timeStamp - last.at < REPEAT_MS &&
      Math.abs(event.clientX - last.x) <= REPEAT_PX &&
      Math.abs(event.clientY - last.y) <= REPEAT_PX
    );
  }, []);

  return useMemo(() => ({ markSwap, isRepeat }), [markSwap, isRepeat]);
}
