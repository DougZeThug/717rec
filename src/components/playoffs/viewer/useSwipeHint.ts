import { type RefObject, useEffect, useState } from 'react';

/**
 * Whether later rounds sit off the right of the box, and whether the reader has
 * scrolled to them already.
 *
 * The viewer's render is asynchronous and not awaited, so the container is
 * empty at mount and any one-off measurement would report "it fits". The
 * element that grows is the inner container, which is drawn at max-content
 * width: the scroller and the wrapper keep the viewport's width however wide
 * the bracket gets, so observing those alone would never fire again. The
 * scroller is still observed for rotation and window resizes.
 *
 * Re-runs when the render finishes and when a refresh replaces the container
 * node, so the observation never ends up attached to a node React has thrown
 * away.
 */
export const useSwipeHint = (
  scrollerRef: RefObject<HTMLElement | null>,
  containerRef: RefObject<HTMLElement | null>,
  refreshKey: string,
  isInitialized: boolean
): { isWider: boolean; hasScrolled: boolean } => {
  const [canScrollSideways, setCanScrollSideways] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);

  useEffect(() => {
    const scroller = scrollerRef.current;
    // `undefined` rather than a bare return: the effect returns a cleanup below,
    // and an arrow has to be consistent about whether it returns anything.
    if (!scroller) return undefined;
    if (typeof ResizeObserver === 'undefined') return undefined;

    const measure = () => {
      const overflowing = scroller.scrollWidth - scroller.clientWidth > 8;
      // Guarded by value: showing the hint changes the page height, which would
      // otherwise call this straight back.
      setCanScrollSideways((current) => (current === overflowing ? current : overflowing));
    };

    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    if (containerRef.current) observer.observe(containerRef.current);
    measure();

    const onScroll = () => setHasScrolled(true);
    scroller.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [scrollerRef, containerRef, refreshKey, isInitialized]);

  return { isWider: canScrollSideways, hasScrolled };
};
