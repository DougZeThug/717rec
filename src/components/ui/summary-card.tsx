import { m } from 'framer-motion';
import { LucideIcon } from 'lucide-react';
import React from 'react';

import { cn } from '@/lib/utils';
import { cardAnimations } from '@/styles/design-system/cards';

export interface SummaryCardProps {
  icon: LucideIcon;
  iconColor: string;
  iconBgColor: string;
  title: string;
  value: React.ReactNode;
  description?: string;
  index?: number;
  className?: string;
}

/** Animated stat tile: icon, title, value, optional description. Plain card colours in every theme. */
export const SummaryCard: React.FC<SummaryCardProps> = ({
  icon: Icon,
  iconColor,
  iconBgColor,
  title,
  value,
  description,
  index = 0,
  className,
}) => {
  return (
    <m.div
      custom={index}
      initial="hidden"
      animate="visible"
      variants={cardAnimations.stagger}
      className={cn('p-4 rounded-xl border shadow-xs bg-card border-border', className)}
    >
      <div className="flex items-center gap-3">
        <div className={cn('flex items-center justify-center rounded-full size-10', iconBgColor)}>
          <Icon size={22} className={iconColor} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="paper-caps uppercase tracking-wide text-xs font-medium text-muted-foreground font-inter">
            {title}
          </h3>
          <p className="font-mono text-lg font-bold text-foreground">{value}</p>
          {description && (
            <p className="text-xs text-muted-foreground font-medium truncate" title={description}>
              {description}
            </p>
          )}
        </div>
      </div>
    </m.div>
  );
};
