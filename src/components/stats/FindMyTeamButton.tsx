import { Crosshair } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * "Find my team" on Standings: scrolls the signed-in member's row into view and
 * moves focus to it. It never reorders the official list. Drawn only when the
 * member's team has a row on screen.
 */
export const FindMyTeamButton: React.FC<{ onFind: () => void; className?: string }> = ({
  onFind,
  className,
}) => (
  <Button
    type="button"
    variant="outline"
    size="sm"
    onClick={onFind}
    aria-label="Find my team"
    className={cn('min-h-11 gap-1 px-2 text-xs md:gap-1.5 md:px-3', className)}
  >
    <Crosshair className="size-3.5" aria-hidden="true" />
    {/* A phone says "My team", so the button fits beside "Ranked by". */}
    <span>
      <span className="hidden md:inline">Find </span>my team
    </span>
  </Button>
);

/** The visible "Your team" cue on the member's own row. Text, not colour only. */
export const YourTeamTag: React.FC<{ className?: string }> = ({ className }) => (
  <span
    className={cn(
      'paper-mono inline-block border border-current px-1 text-[10px] leading-4 tracking-wide uppercase text-foreground',
      className
    )}
  >
    Your team
  </span>
);
