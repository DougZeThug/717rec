import React from 'react';

import { cn } from '@/lib/utils';

import { skeletonClasses, type SkeletonVariant } from './skeleton-base';

interface ShimmerSkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Width of the skeleton */
  width?: string | number;
  /** Height of the skeleton */
  height?: string | number;
  /** Accepted for callers, but the paper skeleton is always square. */
  circle?: boolean;
  /** Number of skeleton items to render */
  count?: number;
  /** Accepted for callers, but the paper skeleton is always square. */
  variant?: SkeletonVariant;
}

const sizes = {
  sm: 'size-8',
  md: 'size-10',
  lg: 'size-16',
};

/**
 * Skeleton placeholder that prints dotted lines (skeleton-base.ts).
 * `circle` and `variant` are taken out so they do not reach the div.
 */
const ShimmerSkeleton = React.forwardRef<HTMLDivElement, ShimmerSkeletonProps>(
  (
    { className, width, height, circle: _circle, count = 1, variant: _variant, style, ...props },
    ref
  ) => {
    const skeletonStyle: React.CSSProperties = {
      width,
      height,
      ...style,
    };

    // Stable ids per count avoid using array index as React key.
    const skeletonIds = React.useMemo(
      () => Array.from({ length: count }, () => crypto.randomUUID()),
      [count]
    );
    const skeletons = skeletonIds.map((id, i) => (
      <div
        key={id}
        ref={i === 0 ? ref : undefined}
        className={skeletonClasses({ className })}
        style={skeletonStyle}
        {...props}
      />
    ));

    return count === 1 ? skeletons[0] : skeletons;
  }
);

ShimmerSkeleton.displayName = 'ShimmerSkeleton';

/**
 * Skeleton for avatar/profile images
 */
const AvatarSkeleton: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ size = 'md', className }) => {
  return <ShimmerSkeleton circle className={cn(sizes[size], className)} />;
};

export { AvatarSkeleton, ShimmerSkeleton };
