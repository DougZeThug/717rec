import React from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import type { LastSeasonRecord } from './useLastSeasonRecord';

interface LastSeasonValueProps {
  record: LastSeasonRecord;
  /** Text size and alignment of the value. */
  className?: string;
  /** Size of the placeholder while the read loads: one line of the value. */
  skeletonClassName: string;
}

/** A card's last-season value: the record in figures, words, or a placeholder. */
export const LastSeasonValue: React.FC<LastSeasonValueProps> = ({
  record,
  className,
  skeletonClassName,
}) =>
  record.value === null ? (
    <Skeleton className={skeletonClassName} />
  ) : (
    <span className={cn(record.numeric && 'font-mono', className)}>{record.value}</span>
  );
