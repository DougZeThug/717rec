import React from 'react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface MatchReactionButtonProps {
  emoji: string;
  count: number;
  hasReacted: boolean;
  onClick: () => void;
}

const ReactionTooltip: React.FC<MatchReactionButtonProps> = ({
  emoji,
  count,
  hasReacted,
  onClick,
}) => (
  <Tooltip delayDuration={300}>
    <TooltipTrigger asChild>
      <Button
        variant="outlinePainted"
        size="xs"
        className={cn(
          'py-0 h-6 px-1.5 gap-1 text-xs border transition-all duration-150',
          hasReacted
            ? 'bg-accent/30 border-primary/30 hover:bg-accent/40'
            : 'bg-background/80 border-border hover:bg-accent/10'
        )}
        onClick={onClick}
        aria-label={`${emoji} reaction (${count})`}
      >
        <span className="text-sm">{emoji}</span>
        {count > 0 && <span className="text-xs font-medium">{count}</span>}
      </Button>
    </TooltipTrigger>
    <TooltipContent side="top" className="px-3 py-1.5">
      <p className="text-xs">{hasReacted ? 'Remove reaction' : 'Add reaction'}</p>
    </TooltipContent>
  </Tooltip>
);

const MatchReactionButton: React.FC<MatchReactionButtonProps> = (props) => {
  return (
    <TooltipProvider>
      <ReactionTooltip {...props} />
    </TooltipProvider>
  );
};

export default MatchReactionButton;
