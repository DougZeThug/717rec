import { ChevronDown } from 'lucide-react';
import React, { useMemo } from 'react';
import { useLocation } from 'react-router';

import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ErrorDisplay } from '@/components/ui/error-display';
import { useBatchHeadToHead } from '@/hooks/useBatchHeadToHead';
import { cn } from '@/lib/utils';
import { Match } from '@/types';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';

import MatchCard from './MatchCard';

interface TimeSlotMatchGroupProps {
  timeSlot: string;
  matches: Match[];
  onEditMatch?: (match: Match) => void;
  onDeleteMatch?: (matchId: string) => void;
  isFirstTimeSlot?: boolean;
  /** h4 under a date heading of its own; h3 when the night is the band's. */
  heading?: 'h3' | 'h4';
  liveScoredMatchIds?: ReadonlySet<string>;
  /** Live progress of the open matches, by match id. */
  liveProgress?: ReadonlyMap<string, LiveProgress>;
  /** The address names this slot (the reader opened it before leaving): start open. */
  startOpen?: boolean;
  /** Told when the reader opens or closes this slot, so the address can keep it. */
  onSlotToggle?: (timeSlot: string, open: boolean) => void;
}

interface SlotTriggerProps {
  heading: 'h3' | 'h4';
  timeSlot: string;
  matchCount: number;
  isOpen: boolean;
}

const SlotTrigger: React.FC<SlotTriggerProps> = ({
  heading: Heading,
  timeSlot,
  matchCount,
  isOpen,
}) => (
  <Heading>
    <CollapsibleTrigger
      className={cn(
        'flex w-full min-h-11 md:min-h-0 items-center justify-between p-2 text-left text-sm rounded transition-all',
        'paper-chip bg-muted hover:bg-muted-foreground/10'
      )}
    >
      <div className="flex items-center gap-2">
        <span className="font-medium">{timeSlot}</span>
        <Badge variant="secondary" className="text-xs px-2 py-0.5">
          {matchCount} {matchCount === 1 ? 'match' : 'matches'}
        </Badge>
      </div>
      <ChevronDown
        className={cn(
          'size-4 transition-transform duration-200',
          isOpen ? 'transform rotate-180' : ''
        )}
      />
    </CollapsibleTrigger>
  </Heading>
);

const TimeSlotMatchGroup: React.FC<TimeSlotMatchGroupProps> = ({
  timeSlot,
  matches,
  onEditMatch,
  onDeleteMatch,
  isFirstTimeSlot = false,
  heading = 'h3',
  liveScoredMatchIds,
  liveProgress,
  startOpen = false,
  onSlotToggle,
}) => {
  // A link to one match (`/schedule?date=…#match-<id>`) must find its card, and
  // a closed group renders no cards. So the group that holds the named match
  // starts open too, and so does the slot the address names (Back). The
  // address is read for the first state only: the reader still opens and
  // closes the group by hand after that.
  const { hash } = useLocation();
  const [isOpen, setIsOpen] = React.useState(
    () =>
      isFirstTimeSlot ||
      startOpen ||
      (hash.startsWith('#match-') &&
        matches.some((match) => match.id === hash.slice('#match-'.length)))
  );

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    onSlotToggle?.(timeSlot, open);
  };

  // Extract all team pairs for batch H2H query
  const teamPairs = useMemo(
    () =>
      matches.map((match) => ({
        team1Id: match.team1Id,
        team2Id: match.team2Id,
      })),
    [matches]
  );

  // Only fetch H2H data when this time-slot group is expanded
  const {
    getHeadToHead,
    isLoading: isH2HLoading,
    isError: isH2HError,
    refetch: refetchH2H,
  } = useBatchHeadToHead(teamPairs, isOpen);

  return (
    <Collapsible open={isOpen} onOpenChange={handleOpenChange} className="mb-2 overflow-hidden">
      <SlotTrigger
        heading={heading}
        timeSlot={timeSlot}
        matchCount={matches.length}
        isOpen={isOpen}
      />
      <CollapsibleContent>
        {/* One row for the group: without it a failed read just drops every
            card's H2H line, which reads like "no record". */}
        {isH2HError && (
          <ErrorDisplay
            variant="inline"
            error="We couldn't load head-to-head records."
            onRetry={() => refetchH2H()}
            className="mt-2"
          />
        )}
        <div className="pt-2 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {matches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              onEdit={onEditMatch}
              onDelete={onDeleteMatch}
              prefetchedH2H={getHeadToHead(match.team1Id, match.team2Id)}
              isBatchH2HLoading={isH2HLoading}
              liveScoredMatchIds={liveScoredMatchIds}
              liveProgress={liveProgress?.get(match.id)}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};

export default TimeSlotMatchGroup;
