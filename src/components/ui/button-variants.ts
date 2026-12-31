import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

// Keyboard focus on paper: a 2px ink outline, 2px out (cream in dark mode).
const paperFocus =
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream';

// The framed buttons have no focus ring (a ring is a shadow); the ink outline instead.
const framedFocus = `focus-visible:ring-0 focus-visible:ring-offset-0 ${paperFocus}`;

// The stock outline button. The paper outline look covers its edge and fill.
const stockOutline =
  'border border-input bg-background hover:bg-accent hover:text-accent-foreground';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-input text-sm font-medium ring-offset-background transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 touch-manipulation',
  {
    variants: {
      variant: {
        // The paper primary. Its look (paperLooks below) sets the fill and type.
        default: framedFocus,
        // A red danger confirm (Delete, Leave Team) in the paper frame.
        danger: `bg-destructive text-destructive-foreground hover:bg-destructive/90 ${framedFocus}`,
        // A still button whose caller paints its own colours (a double header
        // gradient, a `.paper-button` bracket button). No paper look.
        painted: `bg-gradient-to-br from-cornhole-navy to-cornhole-navy/90 hover:from-cornhole-navy/90 hover:to-cornhole-navy/80 text-white ${framedFocus}`,
        destructive:
          'bg-gradient-to-br from-destructive to-destructive/90 text-destructive-foreground hover:from-destructive/90 hover:to-destructive/80',
        // The paper outline. It keeps its ring and adds the ink outline.
        outline: `${stockOutline} ${paperFocus}`,
        // An outline button whose caller paints its own edge colour. No paper look.
        outlinePainted: `${stockOutline} ${paperFocus}`,
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
        blueOrange: 'bg-primary text-primary-foreground hover:bg-primary/90',
      },
      size: {
        default: 'h-10 min-h-[44px] px-4 py-2',
        xs: 'h-8 min-h-[44px] min-w-[44px] px-2 text-xs',
        sm: 'h-9 min-h-[44px] min-w-[44px] px-3',
        lg: 'h-11 min-h-11 px-8',
        icon: 'size-10 min-h-[44px] min-w-[44px]',
        'icon-sm': 'size-8 min-h-[44px] min-w-[44px]', // Small icon but large touch target
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;

/**
 * The paper primary's frame: a 1.5px ink edge and a hard 3px ink shadow,
 * semibold mono caps (as `.paper-mono`), no gradient. On hover it presses in 2px and the shadow drops
 * to 1px. The edge and shadow are cream in dark mode.
 */
const paperEdge =
  'border-[1.5px] border-solid border-paper-ink bg-none font-semibold font-mono uppercase tracking-[0.06em] shadow-[3px_3px_0_var(--color-paper-ink)] hover:shadow-[1px_1px_0_var(--color-paper-ink)] hover:translate-[2px] dark:border-paper-cream dark:shadow-[3px_3px_0_var(--color-paper-cream)] dark:hover:shadow-[1px_1px_0_var(--color-paper-cream)]';

/** The paper primary (the Join call to action): the frame on logo orange, with ink type. */
const paperPrimary = `${paperEdge} bg-paper-orange hover:bg-paper-orange text-paper-ink`;

/**
 * A paper danger confirm: the frame on the red. Ink type in light
 * mode (white is only 3.5:1 on the light red), white in dark mode (9.6:1 on
 * the dark red). src/styles/__tests__/paperBaseTokens.test.ts checks both.
 */
const paperDanger = `${paperEdge} text-paper-ink dark:text-destructive-foreground`;

/**
 * The paper secondary: open paper at rest (on hover the stock or the caller's
 * fill shows), square, semibold mono caps (as `.paper-mono`), with a 1.5px ink edge (cream in dark mode).
 * The edge width is `!important`: the top bar's and `.paper-button`'s own 1px
 * edge rules (src/styles/paper.css) would beat a plain utility. The colour is
 * not, so a field on a plain page keeps its softer dark-mode edge.
 */
const paperOutline =
  'border-[1.5px]! border-solid! border-paper-ink dark:border-paper-cream rounded-none font-semibold font-mono uppercase tracking-[0.06em] not-hover:bg-transparent';

/** The paper look each variant adds after its caller's classes. */
const paperLooks: Partial<Record<ButtonVariant, string>> = {
  default: paperPrimary,
  danger: paperDanger,
  outline: paperOutline,
};

/**
 * For the button of a form or a question: at large text its words wrap inside it and it grows,
 * 44 px tall at least. The `vw` limit changes nothing at normal text on 320 px or more.
 */
export const growingButton = 'h-auto min-h-[44px] px-[min(1rem,5vw)] whitespace-normal';

interface ButtonClassOptions extends VariantProps<typeof buttonVariants> {
  className?: string;
}

/**
 * A button's classes. The paper look comes after the caller's classes, so the
 * look wins where they clash (a caller's fill, type colour, weight, edge or
 * shadow), as the paper.css rules it replaces did. A caller that paints its
 * own colours uses `painted` or `outlinePainted`, which add no look.
 */
export const buttonClasses = ({ variant, size, className }: ButtonClassOptions): string =>
  cn(buttonVariants({ variant, size }), className, paperLooks[variant ?? 'default']);
