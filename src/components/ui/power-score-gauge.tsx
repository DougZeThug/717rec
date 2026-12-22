import { m, useSpring } from 'framer-motion';
import React, { useEffect, useState } from 'react';

import { animatedStart, motionFeaturesLoaded } from '@/lib/motionFeaturesLoaded';
import { cn } from '@/lib/utils';
import { getPowerScoreColor, getPowerScoreRingColor } from '@/utils/colors/powerScoreColors';

interface PowerScoreGaugeProps {
  score: number | null; // 0-100 scale from v_team_details view; null when the team has no data
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

const sizeConfig = {
  sm: { width: 48, strokeWidth: 4, fontSize: 'text-sm', labelSize: 'text-2xs' },
  md: { width: 64, strokeWidth: 5, fontSize: 'text-lg', labelSize: 'text-xs' },
  lg: { width: 80, strokeWidth: 6, fontSize: 'text-xl', labelSize: 'text-sm' },
};

/** Circular ring gauge that animates a 0-100 power score, color-coded by score thresholds. */
export const PowerScoreGauge: React.FC<PowerScoreGaugeProps> = ({
  score,
  size = 'md',
  showLabel = true,
  className,
}) => {
  const config = sizeConfig[size];
  const radius = (config.width - config.strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Score is already on 0-100 scale; treat null as "no data" so the gauge shows N/A in neutral gray.
  const hasScore = score !== null && score !== undefined;
  const displayScore = hasScore ? score : 0;
  const colorClass = getPowerScoreColor(hasScore ? score : null);

  // Animate the score number
  const [displayValue, setDisplayValue] = useState(0);
  const springValue = useSpring(0, { stiffness: 50, damping: 15 });
  // Decided once: an `m` element without the animation features keeps its
  // first offset, so a later score would leave the ring stale. Without them,
  // a plain circle that React keeps current.
  const [animates] = useState(motionFeaturesLoaded);

  useEffect(() => {
    springValue.set(displayScore);
    const unsubscribe = springValue.on('change', (v) => {
      setDisplayValue(Math.round(v * 10) / 10);
    });
    return () => unsubscribe();
  }, [displayScore, springValue]);

  // Calculate stroke dash offset for the progress ring
  const progress = Math.min(Math.max(displayScore / 100, 0), 1);
  const strokeDashoffset = circumference * (1 - progress);

  // Ring color shares getPowerScoreColor's bands, so it can never disagree with
  // the number rendered inside it.
  const ringColorClass = getPowerScoreRingColor(hasScore ? displayScore : null);
  const ringProps = {
    cx: config.width / 2,
    cy: config.width / 2,
    r: radius,
    fill: 'none',
    strokeWidth: config.strokeWidth,
    strokeLinecap: 'round' as const,
    className: ringColorClass,
    strokeDasharray: circumference,
  };

  return (
    <div className={cn('relative inline-flex items-center justify-center', className)}>
      {/* The ring only repeats the number printed inside it. */}
      <svg
        width={config.width}
        height={config.width}
        className="transform -rotate-90"
        aria-hidden="true"
      >
        {/* Background circle */}
        <circle
          cx={config.width / 2}
          cy={config.width / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={config.strokeWidth}
          className="text-muted/30"
        />

        {/* Progress circle */}
        {animates ? (
          <m.circle
            {...ringProps}
            initial={animatedStart({ strokeDashoffset: circumference })}
            animate={{ strokeDashoffset }}
            transition={{ duration: 1, ease: 'easeOut' }}
          />
        ) : (
          <circle {...ringProps} strokeDashoffset={strokeDashoffset} />
        )}
      </svg>

      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn('font-bold font-mono', config.fontSize, colorClass)}>
          {hasScore ? displayValue.toFixed(1) : 'N/A'}
        </span>
        {showLabel && (
          <span className={cn('text-muted-foreground uppercase tracking-wider', config.labelSize)}>
            PWR
          </span>
        )}
      </div>
    </div>
  );
};
