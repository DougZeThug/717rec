import { skeletonClasses, type SkeletonVariant } from './skeleton-base';

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Accepted for callers, but the paper skeleton is always square. */
  variant?: SkeletonVariant;
}

// Dotted print (skeleton-base.ts). `variant` is taken out so it does not reach the div.
function Skeleton({ className, variant: _variant, ...props }: SkeletonProps) {
  return <div className={skeletonClasses({ className })} {...props} />;
}

export { Skeleton };
