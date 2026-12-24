import React from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { cn } from '@/lib/utils';

/*
 * The poster parts the homepage and the offseason edition (Insights) both print
 * with. In a file of their own, so Insights does not load the homepage hero.
 */

/** 1px print rules. Ink on the light page, cream in dark mode. */
export const RULE = 'border-paper-ink dark:border-paper-cream';
/** Faint rules inside the navy block. */
export const INNER_RULE = 'border-paper-cream/35';

/** The hero runs edge to edge: undo PageLayout's padding (py-3/md:py-5, px-1/sm:px-3/md:px-4/lg:px-5). */
export const BLEED = '-mt-3 md:-mt-5 -mx-1 sm:-mx-3 md:-mx-4 lg:-mx-5';

/**
 * The mono cells are hidden from screen readers (read cell by cell they make
 * no sentence); `srText` says the same thing as one sentence instead.
 */
export const CreditsStrip: React.FC<{
  items: string[];
  srText: string;
  cellClassName?: string;
}> = ({ items, srText, cellClassName }) => (
  <>
    <p className="sr-only">{srText}</p>
    <div className={cn('flex border-b', INNER_RULE)} aria-hidden>
      {items.map((item, i) => (
        <div
          key={item}
          className={cn(
            'paper-mono flex-1 px-2.5 py-2 text-[10px] leading-tight',
            i > 0 && cn('border-l', INNER_RULE),
            cellClassName
          )}
        >
          {item}
        </div>
      ))}
    </div>
  </>
);

/** Printer's crop marks at the four corners of the parent (decoration only). */
export const CropMarks: React.FC = () => (
  <span aria-hidden="true" className="paper-crop pointer-events-none absolute inset-0">
    <span />
    <span />
    <span />
    <span />
  </span>
);

/** A tilted two-line rubber stamp. Decoration only, hidden from screen readers. */
export const Stamp: React.FC<{ lines: [string, string]; className?: string }> = ({
  lines,
  className,
}) => (
  <div
    aria-hidden
    className={cn(
      'paper-display -rotate-9 border-double border-paper-cream text-center text-paper-cream',
      className
    )}
    style={{ lineHeight: 1 }}
  >
    {lines[0]}
    <br />
    {lines[1]}
  </div>
);

/**
 * One square link bar. `orange` is the main action (ink text on logo orange).
 * `detail` is a small second line, with the words a screen reader hears for it.
 */
export const BarLink: React.FC<{
  to: string;
  label: string;
  detail?: { text: string; spoken: string };
  orange?: boolean;
  className?: string;
  labelClassName?: string;
}> = ({ to, label, detail, orange = false, className, labelClassName }) => (
  <Link
    to={to}
    aria-label={detail && `${label}, ${detail.spoken}`}
    className={cn(
      'paper-mono flex items-center justify-between gap-3 text-xs no-underline',
      'transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-4px]',
      orange
        ? 'paper-ink bg-paper-orange text-paper-ink hover:bg-[#f07a1f] focus-visible:outline-paper-ink'
        : 'text-paper-cream hover:bg-paper-cream/10 focus-visible:outline-paper-cream',
      className
    )}
  >
    <span className={labelClassName}>
      {label}
      {/* Capped in the three-column desktop bar, where 200% text has no room for more. */}
      {detail && (
        <span className="block text-[0.625rem] leading-tight md:text-[min(0.625rem,12px)]">
          {detail.text}
        </span>
      )}
    </span>
    <span aria-hidden>→</span>
  </Link>
);

/** A team's mark in a ruled cream square. The name is always printed beside it. */
export const LogoSquare: React.FC<{
  team: { teamName: string; logoUrl: string | null };
  className?: string;
}> = ({ team, className }) => (
  // min-h-0: a logo file that is not square must not stretch the box.
  <div className={cn('aspect-square min-h-0 shrink-0 border bg-paper-cream', RULE, className)}>
    <TeamLogo
      imageUrl={team.logoUrl}
      teamName={team.teamName}
      size="fill"
      loading="lazy"
      decorative
      // The square is cream in both themes: ink initials read on it.
      className="bg-transparent text-paper-ink"
    />
  </div>
);

/** A team's name, linked to its page by id. Plain text when the team row is gone. */
export const TeamPageLink: React.FC<{
  team: { teamId: string; teamName: string; hasPage: boolean };
}> = ({ team }) =>
  team.hasPage ? (
    <Link
      to={`/teams/${team.teamId}`}
      // inline-block: a name on two lines keeps one box for the tap area and the outline.
      className={cn(
        'hit-area-44 inline-block max-w-full underline-offset-2 hover:underline',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current'
      )}
    >
      {team.teamName}
    </Link>
  ) : (
    team.teamName
  );
