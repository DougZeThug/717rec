import { HTMLMotionProps, m } from 'framer-motion';
import React from 'react';

import { cn } from '@/lib/utils';
import { gradients } from '@/styles/design-system';
import { cardAnimations } from '@/styles/design-system/cards';

export interface EntityCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: React.ReactNode;
  division?: string;
  isInteractive?: boolean;
  withGradient?: boolean;
  className?: string;
}

/**
 * EntityCard - A wrapper for displaying entities (teams, rankings) with consistent styling
 *
 * Features:
 * - Motion animations for hover/tap
 * - Division-specific gradients (optional)
 * - Consistent border radius and shadows
 */
export const EntityCard: React.FC<EntityCardProps> = ({
  children,
  division: _division,
  isInteractive = true,
  withGradient = true,
  className,
  ...motionProps
}) => (
  <m.div
    className={cn(
      'rounded-lg border shadow-xs h-full border-border bg-card text-card-foreground',
      withGradient && gradients.card.blueOrange,
      className
    )}
    whileHover={isInteractive ? cardAnimations.hover : undefined}
    whileTap={isInteractive ? cardAnimations.tap : undefined}
    transition={{ type: 'spring', stiffness: 400, damping: 25 }}
    {...motionProps}
  >
    {children}
  </m.div>
);
