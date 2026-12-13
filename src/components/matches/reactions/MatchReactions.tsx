import { SmilePlus } from 'lucide-react';
import React, { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/auth-context';
import { useMatchReactions } from '@/hooks/matches/useMatchReactions';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import { animations } from '@/styles/design-system';

import MatchReactionButton from './MatchReactionButton';
import MatchReactionPicker from './MatchReactionPicker';

interface MatchReactionsProps {
  matchId: string;
}

interface AddReactionPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (emoji: string) => void;
}

const AddReactionPopover: React.FC<AddReactionPopoverProps> = ({
  open,
  onOpenChange,
  onSelect,
}) => {
  // On paper the pop-up keeps its own ink frame and hard edge.
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        {/* `min-w-11` is the 44 pixel width Q14 set for the pages people use on a
          phone; the smile icon alone makes a much narrower button. The floor
          stops at md (`md:min-w-0`), so a wide screen keeps the small button. */}
        <Button
          variant="outline"
          size="xs"
          className="py-0 h-6 px-1.5 gap-1 text-xs border min-w-11 md:min-w-0"
          aria-label="Add reaction"
        >
          <SmilePlus className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn('w-auto p-0', !paper && 'border-none shadow-md')}
        align="start"
        sideOffset={5}
      >
        <MatchReactionPicker onSelect={onSelect} />
      </PopoverContent>
    </Popover>
  );
};

const MatchReactions: React.FC<MatchReactionsProps> = ({ matchId }) => {
  const { reactionCounts, toggleReaction, isLoading } = useMatchReactions(matchId);
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const handleReaction = (emoji: string) => {
    if (!user) {
      toast({
        title: 'Sign in required',
        description: 'Please sign in to react to matches',
        variant: 'default',
      });
      return;
    }

    toggleReaction(emoji);
    setOpen(false);
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-1 h-6">
        <Skeleton className="size-6 rounded-full bg-muted/20" />
      </div>
    );
  }

  return (
    <div
      className={cn('flex flex-wrap items-center justify-end gap-1', animations.fadeIn)}
      role="group"
      aria-label="Match reactions"
    >
      {reactionCounts.map((reaction) => (
        <MatchReactionButton
          key={reaction.emoji}
          emoji={reaction.emoji}
          count={reaction.count}
          hasReacted={reaction.hasReacted}
          onClick={() => handleReaction(reaction.emoji)}
        />
      ))}

      <AddReactionPopover open={open} onOpenChange={setOpen} onSelect={handleReaction} />
    </div>
  );
};

export default MatchReactions;
