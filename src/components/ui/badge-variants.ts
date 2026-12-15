import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  // The paper look comes from the `tone` (badgeClasses below). The paper.css
  // `.paper-tag` rules skip a Badge: it carries `data-variant`.
  'paper-tag inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  {
    variants: {
      variant: {
        // The gradients do not show (the paper tag sets `bg-none`). They stay
        // so Tailwind keeps building these classes: hero cards save free-text
        // class names in the database (docs/audits/open-follow-ups.md).
        default:
          'border-transparent bg-gradient-to-r from-primary to-primary/90 text-primary-foreground',
        secondary:
          'border-transparent bg-gradient-to-r from-secondary to-secondary/90 text-secondary-foreground',
        destructive:
          'border-transparent bg-gradient-to-r from-destructive to-destructive/90 text-destructive-foreground',
        outline: 'text-foreground border border-border',
        // Tier badges use the muted division tokens so large lists of team
        // cards stay inside the app theme instead of shouting.
        recreational:
          'border border-[hsl(var(--recreational-soft)/0.3)] bg-[hsl(var(--recreational-soft)/0.15)] text-[hsl(var(--recreational-soft-text))] hover:bg-[hsl(var(--recreational-soft)/0.25)]',
        intermediate:
          'border border-[hsl(var(--intermediate-soft)/0.3)] bg-[hsl(var(--intermediate-soft)/0.15)] text-[hsl(var(--intermediate-soft-text))] hover:bg-[hsl(var(--intermediate-soft)/0.25)]',
        competitive:
          'border border-[hsl(var(--competitive-soft)/0.3)] bg-[hsl(var(--competitive-soft)/0.15)] text-[hsl(var(--competitive-soft-text))] hover:bg-[hsl(var(--competitive-soft)/0.25)]',
        // Double header variant: the yellow tag by default.
        doubleHeader:
          // Dark text: white on amber/orange measured 2.2 to 2.8:1.
          'border-transparent bg-gradient-to-br from-amber-400 to-orange-400 text-gray-950 hover:from-amber-300 hover:to-orange-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

/**
 * The paper tag ("Badges + small print" study, Dec 2026): square, IBM Plex
 * Mono caps, no gradient and no shadow. Line height comes last, so cn() keeps
 * it after the size.
 */
const paperTagShape =
  'rounded-none bg-none shadow-none font-mono font-semibold tracking-[0.04em] uppercase text-[12px] leading-[1.5]';

/** A 1px ink line round the tag (cream in dark mode). */
const paperTagFrame = 'border border-solid';

// The three paper looks. Each lists its hover: and dark: forms, so a caller's
// hover:bg-* or dark:bg-* (MyMatchRow, TimeBlockTeamsList, the tier variants)
// cannot show through: cn() drops them.

/** The default look: an ink outline on open paper (cream in dark mode). */
const paperTagOutline =
  'border-paper-ink bg-transparent hover:bg-transparent text-paper-ink dark:border-paper-cream dark:bg-transparent dark:hover:bg-transparent dark:text-paper-cream';

/** Solid ink with cream type (reversed in dark mode): a win, Final. */
const paperTagSolid =
  'border-paper-ink bg-paper-ink hover:bg-paper-ink text-paper-cream dark:border-paper-cream dark:bg-paper-cream dark:hover:bg-paper-cream dark:text-paper-ink';

/** Yellow with ink type and an ink line in both modes: needs attention. */
const paperTagYellow =
  'border-paper-ink bg-[#ffc629] hover:bg-[#ffc629] text-paper-ink dark:border-paper-ink dark:bg-[#ffc629] dark:hover:bg-[#ffc629] dark:text-paper-ink';

/**
 * A tag's paper look:
 *   - solid: solid ink (a win, Final). The `default` variant's tone.
 *   - alert: yellow (needs attention). The `doubleHeader` variant's tone.
 *   - outline: an ink outline. Every other variant's tone, and division tags.
 *   - keep: a tag on its own coloured block (the navy timeslot header). It
 *     keeps its colours and only takes the shape (a double header keeps the
 *     yellow colours, with no frame).
 */
export type BadgeTone = 'solid' | 'outline' | 'alert' | 'keep';

const variantTone = (variant: BadgeVariant): BadgeTone => {
  if (variant === 'default') return 'solid';
  if (variant === 'doubleHeader') return 'alert';
  return 'outline';
};

const toneLooks: Record<Exclude<BadgeTone, 'keep'>, string> = {
  solid: `${paperTagShape} ${paperTagFrame} ${paperTagSolid}`,
  alert: `${paperTagShape} ${paperTagFrame} ${paperTagYellow}`,
  outline: `${paperTagShape} ${paperTagFrame} ${paperTagOutline}`,
};

const paperTagLook = (variant: BadgeVariant, tone: BadgeTone): string => {
  if (tone !== 'keep') return toneLooks[tone];
  return variant === 'doubleHeader' ? `${paperTagShape} ${paperTagYellow}` : paperTagShape;
};

interface BadgeClassOptions {
  variant?: BadgeVariant | null;
  /** The paper look. Defaults to the variant's own tone. */
  tone?: BadgeTone;
  className?: string;
}

/**
 * A badge's classes. The paper tag comes after the caller's classes, so the tag
 * wins where they clash (a caller's fill, type colour, size, weight or
 * corners), as the paper.css rules it replaces did.
 */
export const badgeClasses = ({ variant, tone, className }: BadgeClassOptions): string => {
  const shownVariant = variant ?? 'default';
  return cn(
    badgeVariants({ variant }),
    className,
    paperTagLook(shownVariant, tone ?? variantTone(shownVariant))
  );
};
