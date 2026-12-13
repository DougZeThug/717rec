import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  // `paper-tag` (and the `paper-tag-*` modifiers callers add) are hooks that
  // paperTagLook() below reads to pick the paper look.
  'paper-tag inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  {
    variants: {
      variant: {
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
        // Winter theme variants - frosted pills
        winter: 'badge-winter',
        winterAccent: 'badge-winter-accent',
        // Double header variant - amber/orange gradient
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
 * Which paper look a tag gets, read from its variant and its merged stock
 * classes:
 *   - solid: the `default` variant and `paper-tag-solid` (a win, Final)
 *   - yellow: the `doubleHeader` variant and `paper-tag-alert` (Postponed)
 *   - outline: every other tag, and division tags (`paper-tag-plain`)
 * A tag on its own coloured block (the navy timeslot header) carries
 * `paper-tag-keep`: it keeps its colours and only takes the shape.
 */
const paperTagLook = (variant: BadgeVariant, stock: string): string => {
  const classes = stock.split(' ');
  const keep = classes.includes('paper-tag-keep');
  const solid =
    !keep &&
    !classes.includes('paper-tag-plain') &&
    (variant === 'default' || classes.includes('paper-tag-solid'));
  const yellow = variant === 'doubleHeader' || classes.includes('paper-tag-alert');
  const frame = keep ? '' : paperTagFrame;
  if (solid) return `${paperTagShape} ${frame} ${paperTagSolid}`;
  if (yellow) return `${paperTagShape} ${frame} ${paperTagYellow}`;
  if (keep) return paperTagShape;
  return `${paperTagShape} ${frame} ${paperTagOutline}`;
};

interface BadgeClassOptions {
  variant?: BadgeVariant | null;
  /** Outside winter: `!useSeasonalThemeBase().isWinterTheme`. */
  paper: boolean;
  className?: string;
}

/**
 * A badge's classes. Winter (`paper: false`) gets the stock classes exactly as
 * before. Paper adds the paper tag after the caller's classes, so the tag wins
 * where they clash (a caller's fill, type colour, size, weight or corners), as
 * the paper.css rules it replaces did.
 */
export const badgeClasses = ({ variant, paper, className }: BadgeClassOptions): string => {
  const stock = cn(badgeVariants({ variant }), className);
  if (!paper) return stock;
  return cn(stock, paperTagLook(variant ?? 'default', stock));
};
