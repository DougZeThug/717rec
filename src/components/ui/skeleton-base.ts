import { cn } from '@/lib/utils';

/**
 * Shared skeleton design tokens and shimmer animation.
 *
 * Both `Skeleton` and `ShimmerSkeleton` build on these so every loading
 * placeholder in the app animates identically. Prefer those primitives over
 * hand-rolled `animate-pulse` / `bg-muted` divs.
 */

export type SkeletonVariant = 'card' | 'input' | 'pill';

export const skeletonVariantClasses: Record<SkeletonVariant, string> = {
  card: 'rounded-card',
  input: 'rounded-input',
  pill: 'rounded-pill',
};

/** Shimmer base class (positioning, background, animation) — no radius. */
// `paper-skel`: a hook that names a loading placeholder.
export const skeletonBaseClass = cn(
  'paper-skel relative overflow-hidden bg-muted',
  'before:absolute before:inset-0',
  // `transform`, not `-translate-x-full`: in Tailwind v4 the translate class
  // uses the separate `translate` property, which would add to the shimmer
  // keyframes' transform instead of being replaced by it.
  'before:[transform:translateX(-100%)]',
  'before:animate-[shimmer_2s_infinite]',
  'before:bg-gradient-to-r',
  'before:from-transparent before:via-foreground/5 before:to-transparent'
);

/**
 * The paper skeleton, outside winter: rows of ink dots (cream in dark mode)
 * that "print" from left to right (`paper-print` in src/styles/paper.css),
 * square, at 35%, with no shimmer. It stays still for reduced motion.
 */
const paperSkeleton = [
  'rounded-none bg-transparent opacity-35',
  'bg-[image:radial-gradient(circle,var(--color-paper-ink)_1px,transparent_1.4px)]',
  'dark:bg-[image:radial-gradient(circle,var(--color-paper-cream)_1px,transparent_1.4px)]',
  'bg-size-[6px_8px] bg-position-[0_50%]',
  'animate-[paper-print_1.6s_steps(12,end)_infinite] motion-reduce:animate-none',
  'before:hidden',
].join(' ');

interface SkeletonClassOptions {
  /** Outside winter: `!useSeasonalThemeBase().isWinterTheme`. */
  paper: boolean;
  /** The radius class (skeletonVariantClasses, or rounded-full for a circle). */
  radius: string;
  className?: string;
}

/**
 * A skeleton's classes. Winter (`paper: false`) gets the shimmer classes
 * exactly as before. Paper adds the dotted print after the caller's classes,
 * so it wins where they clash (a caller's fill or corners), as the paper.css
 * rule it replaces did. Paper is always square, so it leaves the radius out:
 * cn() does not know `rounded-pill`, so `rounded-none` could not drop it.
 */
export const skeletonClasses = ({ paper, radius, className }: SkeletonClassOptions): string =>
  paper
    ? cn(skeletonBaseClass, className, paperSkeleton)
    : cn(skeletonBaseClass, radius, className);
