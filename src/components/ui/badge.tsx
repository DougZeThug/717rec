import { type VariantProps } from 'class-variance-authority';
import React from 'react';

import { badgeClasses, badgeVariants } from './badge-variants';

interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

/**
 * Small label div styled by the shared badgeVariants variant classes.
 * It is a square paper tag (badge-variants.ts).
 * `data-variant` names the variant.
 */
function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div
      data-variant={variant ?? 'default'}
      className={badgeClasses({ variant, className })}
      {...props}
    />
  );
}

export { Badge };
