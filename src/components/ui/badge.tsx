import { type VariantProps } from 'class-variance-authority';
import React from 'react';

import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';

import { badgeClasses, badgeVariants } from './badge-variants';

interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

/**
 * Small label div styled by the shared badgeVariants variant classes.
 * Outside winter it is a square paper tag (badge-variants.ts).
 * `data-variant` names the variant.
 */
function Badge({ className, variant, ...props }: BadgeProps) {
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <div
      data-variant={variant ?? 'default'}
      className={badgeClasses({ variant, paper, className })}
      {...props}
    />
  );
}

export { Badge };
