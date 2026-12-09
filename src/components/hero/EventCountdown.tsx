import { Timer } from 'lucide-react';
import React from 'react';

import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface EventCountdownProps {
  text: string;
  percent: number;
  shouldApplyWinter: boolean;
  className?: string;
}

const EventCountdown: React.FC<EventCountdownProps> = ({
  text,
  percent,
  shouldApplyWinter,
  className,
}) => {
  return (
    <div className={cn('space-y-1', className)}>
      <div
        className={cn(
          'flex items-center gap-2 text-xs',
          shouldApplyWinter ? 'font-inter text-cyan-200/90' : 'paper-mono'
        )}
      >
        {shouldApplyWinter && <Timer className="size-3 text-cyan-300" />}
        <span>{text}</span>
      </div>
      <Progress
        value={percent}
        className={cn(
          shouldApplyWinter
            ? 'h-1.5 bg-cyan-900/40 [&>div]:bg-cyan-400'
            : // Quiet paper: a thin square cream bar.
              'h-1 rounded-none bg-paper-cream/25 [&>div]:bg-paper-cream'
        )}
        aria-label="Event start countdown progress"
      />
    </div>
  );
};

export default EventCountdown;
