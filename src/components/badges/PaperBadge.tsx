import React, { useId } from 'react';

import { STAMP_FILTER_ID, STAMP_PATHS } from '@/components/ui/stampPaths';
import { cn } from '@/lib/utils';
import type { BadgeType, TeamBadgeEvent } from '@/types/badges';

import { BADGE_STAMP_PATHS } from './badgeStampPaths';
import { type Placement, placementOf, PLACEMENTS, sealFacts } from './sealFacts';

export type { Placement } from './sealFacts';

/**
 * Team badges in the "quiet paper" look (Dec 2026, "Badges + small print"
 * study). Championship badges are round seals: champion is solid orange,
 * runner-up is solid navy, third place is an ink outline. Every other badge is
 * a tilted word stamp with a double border.
 */

const ICON_PATHS = { ...BADGE_STAMP_PATHS, trophy: STAMP_PATHS.trophy };
type BadgeIcon = keyof typeof ICON_PATHS;

// The paper ground colours (light and dark). Small marks sit on logos and on
// cream logo tiles too, so outlined marks get this solid backing.
const PAPER_BACKING = 'fill-[#efe7d6] dark:fill-[#16182a]';

type WordTone = 'ink' | 'orange' | 'navy';

/** Seal colours. `disc` paints the round seal, `fg` paints the rings, text and icon. */
const SEAL_TONES: Record<Placement, { disc: string; fg: string }> = {
  champion: { disc: 'fill-paper-orange stroke-paper-orange', fg: 'text-paper-ink' },
  runner_up: {
    disc: 'fill-paper-navy stroke-paper-navy dark:stroke-[#b4b8ff]',
    fg: 'text-paper-cream',
  },
  // Filled with the page colour, so it also reads on a logo or a cream tile.
  third_place: {
    disc: `${PAPER_BACKING} stroke-current`,
    fg: 'text-paper-ink dark:text-paper-cream',
  },
};

// Orange text on light paper needs the darker orange to reach 3:1.
const WORD_TONES: Record<WordTone, string> = {
  ink: 'text-paper-ink dark:text-paper-cream',
  orange: 'text-[#c2560b] dark:text-paper-orange',
  navy: 'text-paper-navy dark:text-[#b4b8ff]',
};

/** The word, icon and colour of each non-championship badge. */
const WORD_STAMPS: Partial<Record<BadgeType, { word: string; icon: BadgeIcon; tone: WordTone }>> = {
  king_slayer: { word: 'King Slayer', icon: 'sword', tone: 'ink' },
  clutch_performer: { word: 'Clutch', icon: 'target', tone: 'ink' },
  consistent_performer: { word: 'Consistent', icon: 'trendUp', tone: 'navy' },
  hot_streak: { word: 'Hot streak', icon: 'fire', tone: 'orange' },
  cold_streak: { word: 'Cold streak', icon: 'snowflake', tone: 'navy' },
  cool_fun_team: { word: 'Cool fun team', icon: 'sparkle', tone: 'orange' },
  ice_cold: { word: 'Ice cold', icon: 'thermometerCold', tone: 'navy' },
  broom_crew: { word: 'Broom crew', icon: 'broom', tone: 'ink' },
  gatekeeper: { word: 'Gatekeeper', icon: 'shield', tone: 'navy' },
  chaos_agent: { word: 'Chaos agent', icon: 'shuffle', tone: 'orange' },
  bully: { word: 'Bully', icon: 'gavel', tone: 'ink' },
};

// About 21 mono characters fit on the bottom arc of the seal.
const ARC_MAX = 21;

// A small, fixed tilt per badge, so a row of stamps looks hand-stamped.
const TILTS = [-5, 3, -2, 4, -4, 2, -3, 5];

const tiltFor = (id: string): number => {
  let sum = 0;
  for (const ch of id) sum += ch.codePointAt(0) ?? 0;
  return TILTS[sum % TILTS.length];
};

/**
 * The bottom arc of a seal: the division and the season, for example
 * "INT HIGH · FALL 2025". Drops the division when the text is too long.
 */
const sealBottomText = (badge: TeamBadgeEvent): string => {
  const { division, season } = sealFacts(badge);
  const full = [division, season].filter(Boolean).join(' · ').toUpperCase();
  if (full.length <= ARC_MAX) return full;
  return season.toUpperCase().slice(0, ARC_MAX);
};

/** A solid icon placed in the middle of a seal or a square stamp. */
const BadgeGlyph: React.FC<{ icon: BadgeIcon; x: number; size: number }> = ({ icon, x, size }) => (
  <svg x={x} y={x} width={size} height={size} viewBox="0 0 256 256" aria-hidden>
    <path d={ICON_PATHS[icon]} fill="currentColor" />
  </svg>
);

const roughStyle = (rotate: number): React.CSSProperties => ({
  transform: `rotate(${rotate}deg)`,
  filter: `url(#${STAMP_FILTER_ID})`,
});

// ---------- Small marks (lists and the team header) ----------

/** A small round seal with an icon. Fills the box it sits in. */
const MiniSeal: React.FC<{ placement: Placement; rotate: number }> = ({ placement, rotate }) => {
  const tone = SEAL_TONES[placement];
  return (
    <svg
      viewBox="0 0 132 132"
      className={cn('size-full', tone.fg)}
      style={roughStyle(rotate)}
      aria-hidden
      focusable="false"
      data-paper-badge="seal"
    >
      <circle cx="66" cy="66" r="60" strokeWidth="8" className={tone.disc} />
      <circle cx="66" cy="66" r="46" fill="none" stroke="currentColor" strokeWidth="4" />
      <BadgeGlyph icon={placement === 'champion' ? 'trophy' : 'medal'} x={38} size={56} />
    </svg>
  );
};

/** A small square stamp with a double border and an icon. Fills its box. */
const MiniWordStamp: React.FC<{ icon: BadgeIcon; tone: WordTone; rotate: number }> = ({
  icon,
  tone,
  rotate,
}) => (
  <svg
    viewBox="0 0 48 48"
    className={cn('size-full', WORD_TONES[tone])}
    style={roughStyle(rotate)}
    aria-hidden
    focusable="false"
    data-paper-badge="word"
  >
    <rect
      x="3"
      y="3"
      width="42"
      height="42"
      className={PAPER_BACKING}
      stroke="currentColor"
      strokeWidth="3"
    />
    <rect x="8" y="8" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <BadgeGlyph icon={icon} x={13} size={22} />
  </svg>
);

// ---------- Large stamps (team page achievements and the detail dialog) ----------

/** The full seal: rings, the place on the top arc, division and season below. */
const LargeSeal: React.FC<{ placement: Placement; bottom: string; rotate: number }> = ({
  placement,
  bottom,
  rotate,
}) => {
  const id = useId().replace(/:/g, '');
  const tone = SEAL_TONES[placement];
  const top = PLACEMENTS.find(([key]) => key === placement)?.[1].toUpperCase() ?? '';
  const textProps = {
    fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
    fontSize: 10.5,
    fontWeight: 600,
    letterSpacing: 1.6,
    fill: 'currentColor',
  };
  return (
    <svg
      viewBox="0 0 132 132"
      className={cn('size-24 md:size-28', tone.fg)}
      style={roughStyle(rotate)}
      aria-hidden
      focusable="false"
      data-paper-badge="seal"
    >
      <defs>
        <path id={`${id}-top`} d="M66,66 m-47,0 a47,47 0 1,1 94,0" />
        <path id={`${id}-bottom`} d="M66,66 m-53,0 a53,53 0 0,0 106,0" />
      </defs>
      <circle cx="66" cy="66" r="63" strokeWidth="3" className={tone.disc} />
      <circle cx="66" cy="66" r="56" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="66" cy="66" r="36" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text {...textProps}>
        <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">
          {top}
        </textPath>
      </text>
      {/* A space between the two arcs. SVG draws nothing for it, but without
          it the seal's text reads "CHAMPIONCOMP · FALL 2026", and the button's
          name ("Champion, Comp, Fall 2026") then fails label-in-name. */}{' '}
      <text {...textProps}>
        <textPath href={`#${id}-bottom`} startOffset="50%" textAnchor="middle">
          {bottom}
        </textPath>
      </text>
      <BadgeGlyph icon={placement === 'champion' ? 'trophy' : 'medal'} x={49} size={34} />
    </svg>
  );
};

/** The full word stamp: icon and word in a double border. */
const LargeWordStamp: React.FC<{
  word: string;
  icon: BadgeIcon;
  tone: WordTone;
  rotate: number;
}> = ({ word, icon, tone, rotate }) => (
  <span
    aria-hidden
    data-paper-badge="word"
    className={cn(
      'inline-flex items-center gap-2 whitespace-nowrap border-[3px] border-current px-3.5 pt-2.5 pb-[9px]',
      'outline-[1.5px] outline-solid outline-current outline-offset-[-7px]',
      WORD_TONES[tone]
    )}
    style={roughStyle(rotate)}
  >
    <svg viewBox="0 0 256 256" width={20} height={20} aria-hidden focusable="false">
      <path d={ICON_PATHS[icon]} fill="currentColor" />
    </svg>
    <span className="paper-display text-[20px] md:text-[24px]" style={{ lineHeight: 0.9 }}>
      {word}
    </span>
  </span>
);

const FALLBACK_STAMP = { word: 'Badge', icon: 'medal' as const, tone: 'ink' as const };

interface PaperBadgeMarkProps {
  badge: TeamBadgeEvent;
  /** Small marks for lists, large stamps for the team page and the dialog. */
  large?: boolean;
}

/**
 * A small placement seal on its own, for places that know the placement but
 * have no badge row (the History standings and champion lists). Decorative:
 * the caller gives the words (for example an sr-only "Champion").
 */
export const PaperPlacementSeal: React.FC<{
  placement: Placement;
  className?: string;
}> = ({ placement, className }) => (
  <span className={cn('inline-block shrink-0', className)}>
    <MiniSeal placement={placement} rotate={placement === 'champion' ? -4 : 3} />
  </span>
);

/** The paper drawing of one badge: a seal or a word stamp, small or large. */
export const PaperBadgeMark: React.FC<PaperBadgeMarkProps> = ({ badge, large = false }) => {
  const rotate = tiltFor(badge.id);
  const placement = placementOf(badge.badge_type);

  if (placement) {
    return large ? (
      <LargeSeal placement={placement} bottom={sealBottomText(badge)} rotate={rotate} />
    ) : (
      <MiniSeal placement={placement} rotate={rotate} />
    );
  }

  const stamp = WORD_STAMPS[badge.badge_type] ?? FALLBACK_STAMP;
  return large ? (
    <LargeWordStamp {...stamp} rotate={rotate} />
  ) : (
    <MiniWordStamp icon={stamp.icon} tone={stamp.tone} rotate={rotate} />
  );
};
