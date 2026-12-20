import React from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { cn } from '@/lib/utils';
import { toTeamSlug } from '@/utils/teamSlug';

/**
 * The homepage hero in the "quiet paper" look (Dec 2026 design): a flat navy
 * print block with soft ink, a mono credits strip, a giant condensed 717REC
 * with an off-register orange copy, and square orange link bars.
 */

/* Resized WebP copies of the 1920px logo PNG (public/images/logo/). The PNG
   stays for social previews. The browser picks the smallest copy that is
   sharp at the screen's pixel density, so a phone gets 2 KB to 5 KB, not 156 KB. */
const LOGO_SRC = '/images/logo/logo-717rec-300.webp';
const LOGO_SRCSET = [96, 192, 300, 600]
  .map((w) => `/images/logo/logo-717rec-${w}.webp ${w}w`)
  .join(', ');
const LOGO_ALT = '717REC cornhole league logo';

const SR_TAGLINE = <span className="sr-only"> — Lancaster&apos;s Premier Cornhole League</span>;

/** 1px print rules. Ink on the light page, cream in dark mode. */
const RULE = 'border-paper-ink dark:border-paper-cream';
/** Faint rules inside the navy block. */
const INNER_RULE = 'border-paper-cream/35';

/** The hero runs edge to edge: undo PageLayout's padding (py-3/md:py-5, px-1/sm:px-3/md:px-4/lg:px-5). */
const BLEED = '-mt-3 md:-mt-5 -mx-1 sm:-mx-3 md:-mx-4 lg:-mx-5';

/** What a screen reader hears for the visitor heroes' credits strip. */
const VISITOR_CREDITS = 'Cornhole league at Marion Court, Lancaster, PA.';

/**
 * The member masthead's strip as one sentence: "Fall 2026, Week 8, at Marion
 * Court." A blank label (seasons still loading) leaves just the venue.
 */
const mastheadCredits = (seasonLabel: string): string => {
  const label = seasonLabel.trim().replaceAll(' · ', ', ');
  return label ? `${label}, at Marion Court.` : 'At Marion Court.';
};

/**
 * The mono cells are hidden from screen readers (read cell by cell they make
 * no sentence); `srText` says the same thing as one sentence instead.
 */
const CreditsStrip: React.FC<{ items: string[]; srText: string; cellClassName?: string }> = ({
  items,
  srText,
  cellClassName,
}) => (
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
const CropMarks: React.FC = () => (
  <span aria-hidden="true" className="paper-crop pointer-events-none absolute inset-0">
    <span />
    <span />
    <span />
    <span />
  </span>
);

/** "Thursday nights" rubber stamp. Decoration only, hidden from screen readers. */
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
  labelClassName?: string;
}> = ({ to, label, orange = false, className, labelClassName }) => (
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
    <span className={labelClassName}>{label}</span>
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
    <CreditsStrip
      items={['Cornhole league', 'Marion Court', 'Lancaster, PA']}
      srText={VISITOR_CREDITS}
    />
    <div className="px-4 pt-[18px]">
      <div className="relative inline-block">
        <CropMarks />
        <img
          src={LOGO_SRC}
          srcSet={LOGO_SRCSET}
          sizes="96px"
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
    <p className="px-4 pt-3 pb-[18px] text-lg italic">Where Bags Fly and Beers Flow</p>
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
        <CreditsStrip
          items={['Cornhole league', 'Marion Court', 'Lancaster, PA']}
          srText={VISITOR_CREDITS}
        />
        <h1
          className="paper-display paper-misregister mt-[26px] ml-[18px] text-paper-cream"
          style={{ fontSize: 'min(19vw, 280px)' }}
        >
          717Rec
          {SR_TAGLINE}
        </h1>
        <p className="px-6 pt-[18px] pb-7 text-2xl italic lg:text-[26px]">
          Where Bags Fly and Beers Flow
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
      <div className="flex min-w-0 flex-col items-center justify-center gap-6 border-l border-paper-ink p-8">
        <div className="relative w-full max-w-[300px]">
          <CropMarks />
          <img
            src={LOGO_SRC}
            srcSet={LOGO_SRCSET}
            sizes="300px"
            alt={LOGO_ALT}
            width={300}
            height={300}
            fetchPriority="high"
            loading="eager"
            decoding="sync"
            className="block aspect-square w-full"
          />
        </div>
        {/* Under the logo, not on it: over the white logo frame it would not read. */}
        <Stamp className="border-[5px] px-3.5 pt-2 pb-1.5 text-4xl" />
      </div>
    </div>
  </section>
);

/** The member's team: the masthead's title. */
export interface MastheadTeam {
  name: string;
  /** The team's logo. With none, TeamLogo shows the team's initials. */
  logoUrl: string | null;
}

/**
 * Below 360px a long season name ("Summer 1 2026 · Week 10") wraps to two
 * lines. The masthead's strip cells are two lines tall there in every state
 * (placeholder, blank, loaded), so the band does not grow 12px when the name
 * arrives. 41px = py-2 (16px) + two 12.5px lines (10px, leading-tight).
 */
const MASTHEAD_CELL = 'max-[360px]:min-h-[41px]';

/**
 * The team's logo and name, one link to its page. The name takes at most two
 * lines, and its box is two lines tall in every state (a one-line name, the
 * placeholder), so the band does not change height when the name arrives.
 * With no team (the placeholder) the same boxes are drawn empty, with no link.
 * The phone copy keeps level-1 heading semantics.
 */
const MastheadTitle: React.FC<{ team: MastheadTeam | null; phone?: boolean }> = ({
  team,
  phone = false,
}) => {
  const content = (
    <>
      <span className="relative block shrink-0">
        <CropMarks />
        {team ? (
          <TeamLogo imageUrl={team.logoUrl} teamName={team.name} size="title" decorative />
        ) : (
          <span className="block size-16" />
        )}
      </span>
      {/* min(): two lines of a long name must fit beside the logo on a 320px phone. */}
      <span
        className="paper-display paper-misregister flex min-h-[1.8em] min-w-0 items-center"
        style={{ fontSize: phone ? 'min(32px, 9vw)' : '56px', lineHeight: 0.9 }}
      >
        {team && (
          <span className="line-clamp-2 decoration-2 underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">
            {team.name}
          </span>
        )}
      </span>
    </>
  );
  const rowClassName = cn('flex items-center', phone ? 'gap-4' : 'gap-7');
  const padding = phone ? 'px-4 pt-3.5 pb-4' : 'px-6 pt-[22px] pb-[26px]';

  if (!team) return <div className={cn(rowClassName, padding)}>{content}</div>;

  const link = (
    <Link
      to={`/teams/${toTeamSlug(team.name)}`}
      // A label, not an sr-only span: Chrome reads an sr-only span as its own
      // block and puts a space before the comma ("Name , your team").
      aria-label={`${team.name}, your team`}
      className={cn(
        rowClassName,
        'group text-paper-cream no-underline',
        'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper-cream'
      )}
    >
      {content}
    </Link>
  );
  return phone ? (
    <div role="heading" aria-level={1} className={padding}>
      {link}
    </div>
  ) : (
    <h1 className={cn(padding, 'text-paper-cream')}>{link}</h1>
  );
};

/** The desktop link bar: standings and schedule. The title links the team. */
const MastheadLinks: React.FC = () => (
  <div className="grid grid-cols-2 border-t border-paper-ink">
    <BarLink to="/stats" label="View standings" className="h-14 px-6" />
    <BarLink to="/schedule" label="See schedule" className={cn('h-14 px-6 border-l', INNER_RULE)} />
  </div>
);

interface MastheadBandProps {
  strip: React.ReactNode;
  team: MastheadTeam | null;
  placeholder: boolean;
}

/** Phone. Only one real <h1> per page: the desktop band owns it. */
const MastheadPhoneBand: React.FC<MastheadBandProps> = ({ strip, team, placeholder }) => (
  <section
    className={cn(
      'md:hidden paper-ink bg-paper-navy text-paper-cream border-b overflow-hidden',
      RULE,
      BLEED
    )}
  >
    <div className={cn(placeholder && 'invisible')}>
      {strip}
      <MastheadTitle team={team} phone />
    </div>
  </section>
);

const MastheadDesktopBand: React.FC<MastheadBandProps> = ({ strip, team, placeholder }) => (
  <section
    className={cn('hidden md:block paper-ink bg-paper-navy text-paper-cream border-b', RULE, BLEED)}
  >
    <div className="mx-auto max-w-[1280px] lg:border-x lg:border-paper-ink">
      <div className={cn(placeholder && 'invisible')}>
        {strip}
        <MastheadTitle team={team} />
        <MastheadLinks />
      </div>
    </div>
  </section>
);

/**
 * The member masthead: an approved team member sees this compact navy band
 * instead of the recruitment poster. A credits strip (season, venue), then the
 * member's team as the title: its logo and name, a link to its page. The
 * league's name stays in the top nav. No tagline, no stamp and no Join bar.
 * From 768px a link bar follows: standings and schedule.
 *
 * `placeholder` draws the same band with nothing visible in it. HeroSection
 * shows it while it cannot yet tell a member from a visitor, so a member does
 * not see the tall poster flash and collapse.
 */
export const PaperMemberMasthead: React.FC<{
  /** The first strip cell: "Playoffs", "Fall 2026 · Week 8" or "Off-season". */
  seasonLabel: string;
  team: MastheadTeam | null;
  placeholder?: boolean;
}> = ({ seasonLabel, team, placeholder = false }) => {
  const strip = (
    <CreditsStrip
      items={[seasonLabel, 'Marion Court']}
      srText={mastheadCredits(seasonLabel)}
      cellClassName={MASTHEAD_CELL}
    />
  );
  return (
    <div
      aria-hidden={placeholder || undefined}
      data-hero={placeholder ? 'placeholder' : 'masthead'}
    >
      <MastheadPhoneBand strip={strip} team={team} placeholder={placeholder} />
      <MastheadDesktopBand strip={strip} team={team} placeholder={placeholder} />
    </div>
  );
};
