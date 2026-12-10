import React from 'react';

import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

import { PaperPlacementSeal, type Placement } from './PaperBadge';

const LABELS: Record<Placement, [one: string, many: string]> = {
  champion: ['title', 'titles'],
  runner_up: ['runner-up finish', 'runner-up finishes'],
  third_place: ['third-place finish', 'third-place finishes'],
};

interface PlacementCountProps {
  placement: Placement;
  count: number;
  /** Seal size on paper. */
  sealClassName?: string;
  className?: string;
  /** What winter shows instead (the old emoji markup), so winter does not change. */
  winter: React.ReactNode;
}

/**
 * A placement mark with a count, for lists such as the career rankings.
 * Paper prints the seal (orange champion, navy runner-up, ink third) and a
 * mono "×N" when there is more than one. Screen readers hear "2 titles".
 */
export const PlacementCount: React.FC<PlacementCountProps> = ({
  placement,
  count,
  sealClassName = 'size-4',
  className,
  winter,
}) => {
  const { isWinterTheme } = useSeasonalThemeBase();
  if (isWinterTheme) return <>{winter}</>;

  const times = count > 1 ? `×${count}` : '';
  const label = `${count} ${LABELS[placement][count === 1 ? 0 : 1]}`;

  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} data-placement={placement}>
      <PaperPlacementSeal placement={placement} className={sealClassName} />
      {times && (
        <span aria-hidden className="font-mono text-xs tabular-nums">
          {times}
        </span>
      )}
      <span className="sr-only">{label}</span>
    </span>
  );
};
