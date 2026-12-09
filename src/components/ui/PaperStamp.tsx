import React from 'react';

import { cn } from '@/lib/utils';

import { STAMP_FILTER_ID, STAMP_PATHS } from './stampPaths';

/**
 * Stamped icons for the "quiet paper" look (Dec 2026, icon study option E).
 *
 * Solid icons from Phosphor Icons (Fill weight, v2.1.1, MIT licence). Only the
 * few paths we use are copied into ./stampPaths, so the app does not need the
 * package.
 *
 * Each icon sits in a small square, tilted a few degrees, with a rough-edge
 * SVG filter so it reads like a rubber stamp. The rest of the app keeps Lucide.
 */

type StampIconName = keyof typeof STAMP_PATHS;

/**
 * The rough-edge filter, rendered once on every page (AppNavigation). Zero size and
 * hidden from screen readers.
 */
export const PaperStampFilter: React.FC = () => (
  <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
    <defs>
      <filter id={STAMP_FILTER_ID} x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves={2} seed={11} result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={1.6} />
      </filter>
    </defs>
  </svg>
);

interface PaperStampProps {
  icon: StampIconName;
  /** Tilt in degrees. Keep it small (about 2 to 5) so it looks hand-stamped. */
  rotate: number;
  /** Icon size in px. The square is about 1.6 times this. */
  size?: number;
  className?: string;
}

/**
 * One stamped icon: a tilted square with a solid icon inside. The square has
 * no fill by default. Callers (or CSS) give it `paper-stamp-box` colours.
 */
export const PaperStamp: React.FC<PaperStampProps> = ({ icon, rotate, size = 22, className }) => {
  const box = Math.round(size * 1.64);
  return (
    <span
      aria-hidden
      className={cn('paper-stamp-box inline-flex items-center justify-center', className)}
      style={{
        width: box,
        height: box,
        transform: `rotate(${rotate}deg)`,
        filter: `url(#${STAMP_FILTER_ID})`,
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 256 256"
        width={size}
        height={size}
        fill="currentColor"
        focusable="false"
      >
        <path d={STAMP_PATHS[icon]} />
      </svg>
    </span>
  );
};
