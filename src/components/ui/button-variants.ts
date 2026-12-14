import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';
import { gradients } from '@/styles/design-system';

// Keyboard focus on paper: a 2px ink outline, 2px out (cream in dark mode).
const paperFocus =
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-input text-sm font-medium ring-offset-background transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 touch-manipulation',
  {
    variants: {
      variant: {
        // paper-btn and paper-btn-outline: hooks that paperButtonLook() below
        // reads to pick the paper look.
        default: `${gradients.button.primary} paper-btn`,
        destructive:
          'bg-gradient-to-br from-destructive to-destructive/90 text-destructive-foreground hover:from-destructive/90 hover:to-destructive/80',
        outline:
          'border border-input bg-background hover:bg-accent hover:text-accent-foreground paper-btn-outline',
        secondary: gradients.button.secondary,
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
        blueOrange: gradients.button.blueOrange,
      },
      size: {
        default: 'h-10 min-h-[44px] px-4 py-2',
        xs: 'h-8 min-h-[44px] min-w-[44px] px-2 text-xs',
        sm: 'h-9 min-h-[44px] min-w-[44px] px-3',
        lg: 'h-11 min-h-11 px-8',
        icon: 'size-10 min-h-[44px] min-w-[44px]',
        'icon-sm': 'size-8 min-h-[44px] min-w-[44px]', // Small icon but large touch target
      },
      // The paper look, outside winter. buttonClasses() turns it on. It is off
      // by default, so a caller that forgets it shows the stock button on the
      // paper pages, where it is easy to see, and never in winter.
      paper: { true: '', false: '' },
    },
    compoundVariants: [
      // Paper default: no focus ring (a ring is a shadow); the ink outline instead.
      {
        variant: 'default',
        paper: true,
        class: `focus-visible:ring-0 focus-visible:ring-offset-0 ${paperFocus}`,
      },
      // Paper outline: keeps its ring and adds the ink outline.
      { variant: 'outline', paper: true, class: paperFocus },
    ],
    defaultVariants: {
      variant: 'default',
      size: 'default',
      paper: false,
    },
  }
);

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
 * A paper danger confirm: the frame on its caller's red. Ink type in light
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

/**
 * Which paper look a button gets, read from its merged stock classes. Only a
 * button that keeps the stock colours changes: the default button that keeps
 * the stock navy stop (`from-cornhole-navy`) turns orange, and the outline
 * button that keeps the stock `border-input` gets the ink edge. A caller that
 * paints its own gradient or border colour loses those classes in cn(), so it
 * keeps its own look. Small `.paper-button` buttons (playoff brackets) keep
 * their own ink outline, so a live bracket stays the one orange button.
 */
const paperButtonLook = (stock: string): string => {
  const classes = stock.split(' ');
  if (
    classes.includes('paper-btn') &&
    classes.includes('from-cornhole-navy') &&
    !classes.includes('paper-button')
  ) {
    // A danger confirm (Delete, Leave Team) keeps the red its caller paints
    // (`bg-destructive`) inside the paper frame.
    return classes.includes('bg-destructive') ? paperDanger : paperPrimary;
  }
  if (classes.includes('paper-btn-outline') && classes.includes('border-input')) {
    return paperOutline;
  }
  return '';
};

type ButtonClassOptions = Omit<VariantProps<typeof buttonVariants>, 'paper'> & {
  /** Outside winter: `!useSeasonalThemeBase().isWinterTheme`. */
  paper: boolean;
  className?: string;
};

/**
 * A button's classes. Winter (`paper: false`) gets the stock classes exactly as
 * before. Paper adds the paper look after the caller's classes, so the look
 * wins where they clash (a caller's fill, type colour, weight, edge or
 * shadow), as the paper.css rules it replaces did. A caller that wants its
 * own colours changes the stock ones away (see paperButtonLook).
 */
export const buttonClasses = ({ variant, size, paper, className }: ButtonClassOptions): string => {
  const stock = cn(buttonVariants({ variant, size }), className);
  if (!paper) return stock;
  return cn(buttonVariants({ variant, size, paper }), className, paperButtonLook(stock));
};
