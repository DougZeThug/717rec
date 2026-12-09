import { cva } from 'class-variance-authority';

export const badgeVariants = cva(
  // `paper-tag` is a hook for the quiet paper pages (src/styles/paper.css):
  // there every badge is a square mono tag. It does nothing elsewhere.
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
