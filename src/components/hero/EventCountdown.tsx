import React from 'react';

import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface EventCountdownProps {
  text: string;
  percent: number;
  className?: string;
}

const EventCountdown: React.FC<EventCountdownProps> = ({ text, percent, className }) => {
  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-center gap-2 text-xs paper-mono">
        <span>{text}</span>
      </div>
      <Progress
        value={percent}
        // Quiet paper: a thin square cream bar.
        className="h-1 rounded-none bg-paper-cream/25 [&>div]:bg-paper-cream"
        aria-label="Event start countdown progress"
      />
    </div>
  );
};

export default EventCountdown;
