import React from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';

/**
 * The homepage hero in the "quiet paper" look (Dec 2026 design): a flat navy
 * print block with soft ink, a mono credits strip, a giant condensed 717REC
 * with an off-register orange copy, and square orange link bars.
 *
 * The winter theme does not use this. HeroSection keeps the winter hero.
 */

const LOGO_SRC = '/lovable-uploads/59ad55fe-8358-4e10-8e93-3e13a6a46a58.png';
const LOGO_ALT = '717REC cornhole league logo';

const SR_TAGLINE = <span className="sr-only"> — Lancaster&apos;s Premier Cornhole League</span>;

/** 1px print rules. Ink on the light page, cream in dark mode. */
const RULE = 'border-paper-ink dark:border-paper-cream';
/** Faint rules inside the navy block. */
const INNER_RULE = 'border-paper-cream/35';

/** The hero runs edge to edge: undo PageLayout's padding (py-3/md:py-5, px-1/sm:px-3/md:px-4/lg:px-5). */
const BLEED = '-mt-3 md:-mt-5 -mx-1 sm:-mx-3 md:-mx-4 lg:-mx-5';

const CreditsStrip: React.FC<{ items: string[] }> = ({ items }) => (
  <div className={cn('flex border-b', INNER_RULE)} aria-hidden>
    {items.map((item, i) => (
      <div
        key={item}
        className={cn(
          'paper-mono flex-1 px-2.5 py-2 text-[10px] leading-tight',
          i > 0 && cn('border-l', INNER_RULE)
        )}
      >
        {item}
      </div>
    ))}
  </div>
);

/** Printer's crop marks at the four corners of the parent (decoration only). */
const CropMarks: React.FC = () => (
  <span aria-hidden="true" className="paper-crop pointer-events-none absolute inset-0">
    <span />
    <span />
    <span />
    <span />
  </span>
);

/** "Thursday nights" rubber stamp. Decorative: the strip already says it. */
const Stamp: React.FC<{ className?: string }> = ({ className }) => (
  <div
    aria-hidden
    className={cn(
      'paper-display -rotate-9 border-double border-paper-cream text-center text-paper-cream',
      className
    )}
    style={{ lineHeight: 1 }}
  >
    Thursday
    <br />
    nights
  </div>
);

/** One square link bar. `orange` is the main action (ink text on logo orange). */
const BarLink: React.FC<{
  to: string;
  label: string;
  orange?: boolean;
  className?: string;
}> = ({ to, label, orange = false, className }) => (
  <Link
    to={to}
    className={cn(
      'paper-mono flex items-center justify-between gap-3 text-xs no-underline',
      'transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-4px]',
      orange
        ? 'paper-ink bg-paper-orange text-paper-ink hover:bg-[#f07a1f] focus-visible:outline-paper-ink'
        : 'text-paper-cream hover:bg-paper-cream/10 focus-visible:outline-paper-cream',
      className
    )}
  >
    <span>{label}</span>
    <span aria-hidden>→</span>
  </Link>
);

/** Phone: full-width navy block. */
export const PaperMobileHero: React.FC = () => (
  <section
    className={cn(
      'md:hidden paper-ink bg-paper-navy text-paper-cream border-b overflow-hidden',
      RULE,
      BLEED
    )}
  >
    <CreditsStrip items={['Cornhole league', 'Thursday nights', 'Central PA']} />
    <div className="px-4 pt-[18px]">
      <div className="relative inline-block">
        <CropMarks />
        <img
          src={LOGO_SRC}
          alt={LOGO_ALT}
          width={96}
          height={96}
          fetchPriority="high"
          loading="eager"
          decoding="sync"
          className="block h-24 w-24"
        />
      </div>
    </div>
    <Stamp className="absolute top-[52px] right-[18px] z-2 border-4 px-2.5 pt-1.5 pb-1 text-2xl" />
    {/* Only one real <h1> per page: the desktop hero owns it. This copy keeps
        level-1 heading semantics for screen readers. */}
    <div
      role="heading"
      aria-level={1}
      className="paper-display paper-misregister mt-4 ml-2.5"
      style={{ fontSize: 'min(34vw, 132px)' }}
    >
      717Rec
      {SR_TAGLINE}
    </div>
    <p className="px-4 pt-3 pb-[18px] text-lg italic">Where Bags Fly and Beers Flow.</p>
    <BarLink
      to="/join"
      label="Join the League"
      orange
      className="h-14 px-4 border-t border-paper-ink"
    />
  </section>
);

/** Desktop: navy band, title and links on the left, a big logo on the right. */
export const PaperDesktopHero: React.FC = () => (
  <section
    className={cn('hidden md:block paper-ink bg-paper-navy text-paper-cream border-b', RULE, BLEED)}
  >
    <div className="mx-auto grid max-w-[1280px] grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:border-x lg:border-paper-ink">
      <div className="flex min-w-0 flex-col overflow-hidden">
        <CreditsStrip items={['Cornhole league', 'Thursday nights', 'Central PA', 'Est. 717']} />
        <h1
          className="paper-display paper-misregister mt-[26px] ml-[18px] text-paper-cream"
          style={{ fontSize: 'min(19vw, 280px)' }}
        >
          717Rec
          {SR_TAGLINE}
        </h1>
        <p className="px-6 pt-[18px] pb-7 text-2xl italic lg:text-[26px]">
          Where Bags Fly and Beers Flow.
        </p>
        <div className="mt-auto grid grid-cols-3 border-t border-paper-ink">
          <BarLink to="/join" label="Join the League" orange className="h-16 px-6" />
          <BarLink
            to="/stats"
            label="View Standings"
            className={cn('h-16 px-6 border-l', INNER_RULE)}
          />
          <BarLink
            to="/schedule"
            label="See Schedule"
            className={cn('h-16 px-6 border-l', INNER_RULE)}
          />
        </div>
      </div>
      <div className="relative flex min-w-0 flex-col items-center justify-center gap-6 border-l border-paper-ink p-8">
        <span aria-hidden="true" className="pointer-events-none absolute inset-5">
          <CropMarks />
        </span>
        <img
          src={LOGO_SRC}
          alt={LOGO_ALT}
          width={300}
          height={300}
          fetchPriority="high"
          loading="eager"
          decoding="sync"
          className="block aspect-square w-full max-w-[300px]"
        />
        {/* Under the logo, not on it: over the white logo frame it would not read. */}
        <Stamp className="border-[5px] px-3.5 pt-2 pb-1.5 text-4xl" />
      </div>
    </div>
  </section>
);

const QUICK_LINKS = [
  { to: '/stats', label: 'Standings' },
  { to: '/schedule', label: 'Full Schedule' },
  { to: '/history', label: 'History' },
  { to: '/teams', label: 'Teams' },
] as const;

/** Phone: 2x2 quick links, ruled like a printed table, straight under the hero.
    Each link has a big poster number (01 to 04) instead of an icon. */
export const PaperQuickLinks: React.FC = () => (
  <nav
    aria-label="Quick links"
    className={cn('md:hidden grid grid-cols-2 border-b -mx-1 sm:-mx-3', RULE)}
  >
    {QUICK_LINKS.map(({ to, label }, i) => (
      <Link
        key={to}
        to={to}
        className={cn(
          'paper-mono flex h-[60px] items-center justify-between gap-2 px-3.5 text-xs',
          'text-paper-ink no-underline transition-colors dark:text-paper-cream',
          'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
          'focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream',
          i % 2 === 1 && cn('border-l', RULE),
          i >= 2 && cn('border-t', RULE)
        )}
      >
        <span className="flex items-center gap-2.5">
          {/* Poster numbers instead of icons (icon study option E). The darker
              orange keeps 3:1 on the light paper; dark mode uses logo orange. */}
          <span
            aria-hidden
            className="paper-display text-[26px] text-[#c2560b] dark:text-paper-orange"
          >
            {String(i + 1).padStart(2, '0')}
          </span>
          {label}
        </span>
        <span aria-hidden>→</span>
      </Link>
    ))}
  </nav>
);
