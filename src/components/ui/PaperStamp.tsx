import React from 'react';

import { cn } from '@/lib/utils';

/**
 * Stamped icons for the "quiet paper" look (Dec 2026, icon study option E).
 *
 * Solid icons from Phosphor Icons (Fill weight, v2.1.1, MIT licence,
 * Copyright (c) 2023 Phosphor Icons, https://phosphoricons.com). Only the
 * few paths we use are copied here, so the app does not need the package.
 *
 * Each icon sits in a small square, tilted a few degrees, with a rough-edge
 * SVG filter so it reads like a rubber stamp. The rest of the app keeps Lucide.
 */

const PATHS = {
  standings:
    'M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM56.84,75.58a8,8,0,0,1,3.58-10.74l16-8A8,8,0,0,1,88,64v48a8,8,0,0,1-16,0V76.94l-4.42,2.22A8,8,0,0,1,56.84,75.58ZM92,180a8,8,0,0,1,0,16H68a8,8,0,0,1-6.4-12.8l21.67-28.89A3.92,3.92,0,0,0,84,152a4,4,0,0,0-7.77-1.33,8,8,0,0,1-15.09-5.34,20,20,0,1,1,35,18.53L84,180Zm100,4H120a8,8,0,0,1,0-16h72a8,8,0,0,1,0,16Zm0-48H120a8,8,0,0,1,0-16h72a8,8,0,0,1,0,16Zm0-48H120a8,8,0,0,1,0-16h72a8,8,0,0,1,0,16Z',
  schedule:
    'M208,32H184V24a8,8,0,0,0-16,0v8H88V24a8,8,0,0,0-16,0v8H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32Zm0,48H48V48H72v8a8,8,0,0,0,16,0V48h80v8a8,8,0,0,0,16,0V48h24Z',
  teams:
    'M64.12,147.8a4,4,0,0,1-4,4.2H16a8,8,0,0,1-7.8-6.17,8.35,8.35,0,0,1,1.62-6.93A67.79,67.79,0,0,1,37,117.51a40,40,0,1,1,66.46-35.8,3.94,3.94,0,0,1-2.27,4.18A64.08,64.08,0,0,0,64,144C64,145.28,64,146.54,64.12,147.8Zm182-8.91A67.76,67.76,0,0,0,219,117.51a40,40,0,1,0-66.46-35.8,3.94,3.94,0,0,0,2.27,4.18A64.08,64.08,0,0,1,192,144c0,1.28,0,2.54-.12,3.8a4,4,0,0,0,4,4.2H240a8,8,0,0,0,7.8-6.17A8.33,8.33,0,0,0,246.17,138.89Zm-89,43.18a48,48,0,1,0-58.37,0A72.13,72.13,0,0,0,65.07,212,8,8,0,0,0,72,224H184a8,8,0,0,0,6.93-12A72.15,72.15,0,0,0,157.19,182.07Z',
  trophy:
    'M232,64H208V48a8,8,0,0,0-8-8H56a8,8,0,0,0-8,8V64H24A16,16,0,0,0,8,80V96a40,40,0,0,0,40,40h3.65A80.13,80.13,0,0,0,120,191.61V216H96a8,8,0,0,0,0,16h64a8,8,0,0,0,0-16H136V191.58c31.94-3.23,58.44-25.64,68.08-55.58H208a40,40,0,0,0,40-40V80A16,16,0,0,0,232,64ZM48,120A24,24,0,0,1,24,96V80H48v32q0,4,.39,8ZM232,96a24,24,0,0,1-24,24h-.5a81.81,81.81,0,0,0,.5-8.9V80h24Z',
  clock:
    'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm56,112H128a8,8,0,0,1-8-8V72a8,8,0,0,1,16,0v48h48a8,8,0,0,1,0,16Z',
  star: 'M234.29,114.85l-45,38.83L203,211.75a16.4,16.4,0,0,1-24.5,17.82L128,198.49,77.47,229.57A16.4,16.4,0,0,1,53,211.75l13.76-58.07-45-38.83A16.46,16.46,0,0,1,31.08,86l59-4.76,22.76-55.08a16.36,16.36,0,0,1,30.27,0l22.75,55.08,59,4.76a16.46,16.46,0,0,1,9.37,28.86Z',
} as const;

export type StampIconName = keyof typeof PATHS;

/** The id of the rough-edge filter. PaperStampFilter must be in the page. */
export const STAMP_FILTER_ID = 'paper-stamp-rough';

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
        <path d={PATHS[icon]} />
      </svg>
    </span>
  );
};
