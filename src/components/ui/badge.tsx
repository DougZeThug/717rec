import { type VariantProps } from 'class-variance-authority';
import React from 'react';

import { cn } from '@/lib/utils';

import { badgeVariants } from './badge-variants';

interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

/**
 * Small label div styled by the shared badgeVariants variant classes.
 * `data-variant` lets the paper pages colour the tag by its variant.
 */
function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div
      data-variant={variant ?? 'default'}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge };
