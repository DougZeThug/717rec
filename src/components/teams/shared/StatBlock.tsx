import React from 'react';

import { cn } from '@/lib/utils';

interface StatBlockProps {
  label: string;
  value: React.ReactNode;
  className?: string;
  orientation?: 'vertical' | 'horizontal';
  icon?: React.ReactNode;
  gradient?: string;
}

export const StatBlock: React.FC<StatBlockProps> = ({
  label,
  value,
  className = '',
  orientation = 'vertical',
  icon,
  gradient,
}) => {
  // Get gradient based on variant
  const getGradient = () => {
    if (gradient) return gradient;

    return 'bg-gradient-to-br from-white via-blue-50/20 to-orange-50/30 dark:from-gray-800/80 dark:to-gray-900/80 dark:via-none';
  };

  const baseClasses = cn(
    getGradient(),
    'paper-panel p-3 sm:p-4 rounded-lg text-left transition-all duration-200 hover:shadow-md border',
    'border-border'
  );

  const labelClasses = cn(
    // paper-caps: mono caps on the paper page (paper.css).
    'paper-caps font-inter uppercase text-xs tracking-widest',
    'text-muted-foreground'
  );

  // A statistic: same-width digits, so values line up across blocks.
  const valueClasses = cn(
    'font-mono text-base sm:text-lg font-medium tabular-nums',
    'text-foreground'
  );

  if (orientation === 'horizontal') {
    return (
      <div className={`${baseClasses} flex items-center justify-between ${className}`}>
        <div className="flex items-center gap-1.5 sm:gap-2">
          {icon && (
            <span className="text-muted-foreground [&>svg]:w-3.5 [&>svg]:h-3.5 sm:[&>svg]:w-[18px] sm:[&>svg]:h-[18px]">
              {icon}
            </span>
          )}
          <span className={labelClasses}>{label}</span>
        </div>
        <span className={valueClasses}>{value}</span>
      </div>
    );
  }

  return (
    <div className={`${baseClasses} flex flex-col ${className}`}>
      <div className="flex items-center gap-1 sm:gap-2 mb-1 sm:mb-1.5">
        {icon && (
          <span className="text-muted-foreground [&>svg]:w-3.5 [&>svg]:h-3.5 sm:[&>svg]:w-[18px] sm:[&>svg]:h-[18px]">
            {icon}
          </span>
        )}
        <span className={labelClasses}>{label}</span>
      </div>
      <div className={`${valueClasses} text-center text-lg sm:text-xl`}>{value}</div>
    </div>
  );
};
