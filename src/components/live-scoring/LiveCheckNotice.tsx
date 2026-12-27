import React from 'react';

import { Button } from '@/components/ui/button';
import type { LiveCheck } from '@/hooks/live-scoring/useLiveProgress';
import { cn } from '@/lib/utils';

interface LiveCheckNoticeProps {
  check: LiveCheck;
  /** What it means here: "This match may already be over." */
  children: React.ReactNode;
  className?: string;
}

/** Says that live scores could not be read, with Try again. */
export const LiveCheckNotice: React.FC<LiveCheckNoticeProps> = ({
  check: { retry, isRetrying },
  children,
  className,
}) => (
  <div className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2', className)}>
    <p role="status" className="min-w-0 flex-1 basis-48 text-sm text-foreground">
      Live scores couldn’t be checked. {children}
    </p>
    {/* Never disabled: a disabled button drops keyboard focus. */}
    <Button variant="outline" size="sm" className="min-h-11 shrink-0" onClick={retry}>
      {isRetrying ? 'Checking…' : 'Try again'}
    </Button>
  </div>
);
