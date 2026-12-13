import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';

import { skeletonClasses, type SkeletonVariant, skeletonVariantClasses } from './skeleton-base';

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Radius variant matching design tokens */
  variant?: SkeletonVariant;
}

function Skeleton({ className, variant = 'input', ...props }: SkeletonProps) {
  // Dotted print outside winter (skeleton-base.ts); winter keeps the shimmer.
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <div
      className={skeletonClasses({ paper, radius: skeletonVariantClasses[variant], className })}
      {...props}
    />
  );
}

export { Skeleton };
