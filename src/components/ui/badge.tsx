import { type VariantProps } from 'class-variance-authority';
import React from 'react';

import { badgeClasses, type BadgeTone, badgeVariants } from './badge-variants';

interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {
  /** The paper look (solid, outline, alert or keep). Defaults to the variant's own. */
  tone?: BadgeTone;
}

/**
 * Small label div styled by the shared badgeVariants variant classes.
 * It is a square paper tag (badge-variants.ts).
 * `data-variant` names the variant.
 */
function Badge({ className, variant, tone, ...props }: BadgeProps) {
  return (
    <div
      data-variant={variant ?? 'default'}
      className={badgeClasses({ variant, tone, className })}
      {...props}
    />
  );
}

export { Badge };
