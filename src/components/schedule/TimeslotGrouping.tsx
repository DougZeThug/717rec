import { Calendar } from 'lucide-react';
import React from 'react';

import {
  TimeslotGroupHeader,
  TimeslotMatchRowMobile,
  TimeslotTeamCell,
} from '@/components/schedule/timeslot-grouping/TimeslotGroupBits';
import { useTimeslotGrouping } from '@/components/schedule/timeslot-grouping/useTimeslotGrouping';
import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { LoadingState } from '@/components/ui/loading-state';
import { cn } from '@/lib/utils';
import { TeamTimeslot } from '@/types';

interface TimeslotGroupingProps {
  groupedTimeslots: Record<string, TeamTimeslot[]>;
  isLoading: boolean;
  /** The night's match-ups are still to be posted: one line above the cards says so. */
  matchupsToCome?: boolean;
  /** The slot named in the address (the one the reader opened last). Opens on arrival. */
  openSlot?: string | null;
  /** The search the slots are already narrowed to (searchKey). It opens every slot. */
  search?: string;
  /** Told when the reader opens or closes a slot, so the address can keep it. */
  onSlotToggle?: (timeslot: string, open: boolean) => void;
}

/** Two columns on a tablet, three on a wide screen. A phone has the tiles. */
const DESKTOP_GRID = 'grid grid-cols-2 gap-2 lg:grid-cols-3';

interface TimeslotSectionCardProps {
  timeslot: string;
  teams: TeamTimeslot[];
  open: boolean;
  onToggle: () => void;
  isByeWeek?: boolean;
  cardClass: string;
  children: React.ReactNode;
}

/** The open/close panel inside a timeslot card; the trigger shows the time and team count. */
const TimeslotCollapsible = ({
  timeslot,
  teams,
  open,
  onToggle,
  isByeWeek,
  children,
}: Omit<TimeslotSectionCardProps, 'cardClass'>) => (
  <Collapsible open={open} onOpenChange={onToggle} className="w-full">
    <CollapsibleTrigger className="w-full">
      <TimeslotGroupHeader
        timeslot={timeslot}
        teamCount={teams.length}
        expanded={Boolean(open)}
        isByeWeek={isByeWeek}
      />
    </CollapsibleTrigger>
    <CollapsibleContent>{children}</CollapsibleContent>
  </Collapsible>
);

/** Collapsible card for one timeslot. */
const TimeslotSectionCard = ({ cardClass, ...panelProps }: TimeslotSectionCardProps) => (
  <Card
    className={cn(
      'paper-panel paper-box rounded-lg border border-border bg-gradient-to-br from-muted to-card shadow-xs hover:shadow-md dark:shadow-gray-900/20 transition-all duration-300',
      cardClass
    )}
  >
    {/* No side padding on a phone, so the header band and the tiles reach the
        card edge. From md up the card keeps its usual padding. */}
    <CardContent className="p-0 md:p-6 md:pt-0">
      <TimeslotCollapsible {...panelProps} />
    </CardContent>
  </Card>
);

/** Renders collapsible cards of matches per timeslot, plus orange-styled bye-week sections. */
const TimeslotGrouping: React.FC<TimeslotGroupingProps> = ({
  groupedTimeslots,
  isLoading,
  matchupsToCome = false,
  openSlot = null,
  search = '',
  onSlotToggle,
}) => {
  const {
    regularTimeslots,
    byeWeekTimeslots,
    doubleHeaderInfo,
    expandedTimeslots,
    toggleTimeslot,
  } = useTimeslotGrouping(groupedTimeslots, openSlot, search);

  const handleToggle = (timeslot: string) => {
    onSlotToggle?.(timeslot, !expandedTimeslots[timeslot]);
    toggleTimeslot(timeslot);
  };

  if (isLoading) return <LoadingState message="Loading timeslots..." />;
  if (regularTimeslots.length === 0 && byeWeekTimeslots.length === 0) {
    return (
      <div className={cn('text-center py-8 rounded-card', 'bg-muted/40', 'border border-border')}>
        <Calendar className="size-8 mx-auto mb-2 text-muted-foreground" />
        <p className="text-muted-foreground">No timeslots scheduled for this date.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {matchupsToCome && <p className="px-1 text-sm">Match-ups are posted later.</p>}
      {regularTimeslots.map(({ timeslot, teams }) => (
        <TimeslotSectionCard
          key={timeslot}
          timeslot={timeslot}
          teams={teams}
          open={expandedTimeslots[timeslot]}
          onToggle={() => handleToggle(timeslot)}
          cardClass={cn('overflow-hidden border-border transition-all duration-300 p-0')}
        >
          <div className="p-2 md:hidden">
            <div className="grid grid-cols-2 gap-2">
              {teams.map((teamTimeslot) => (
                <TimeslotMatchRowMobile
                  key={teamTimeslot.id}
                  teamTimeslot={teamTimeslot}
                  doubleHeaderInfo={doubleHeaderInfo}
                />
              ))}
            </div>
          </div>
          <div className="hidden md:block p-4">
            <div className={DESKTOP_GRID}>
              {teams.map((teamTimeslot) => (
                <TimeslotTeamCell
                  key={teamTimeslot.id}
                  teamTimeslot={teamTimeslot}
                  doubleHeaderInfo={doubleHeaderInfo}
                />
              ))}
            </div>
          </div>
        </TimeslotSectionCard>
      ))}

      {byeWeekTimeslots.map(({ timeslot, teams }) => (
        <TimeslotSectionCard
          key={timeslot}
          timeslot={timeslot}
          teams={teams}
          open={expandedTimeslots[timeslot]}
          onToggle={() => handleToggle(timeslot)}
          isByeWeek
          cardClass={cn(
            'overflow-hidden border-orange-200 dark:border-orange-700 transition-all duration-300 p-0'
          )}
        >
          <div className="p-2 md:hidden bg-orange-50 dark:bg-orange-900/10">
            <div className="grid grid-cols-2 gap-2">
              {teams.map((teamTimeslot) => (
                <TimeslotMatchRowMobile
                  isByeWeek
                  key={teamTimeslot.id}
                  teamTimeslot={teamTimeslot}
                  doubleHeaderInfo={doubleHeaderInfo}
                />
              ))}
            </div>
          </div>
          <div className="hidden md:block p-4 bg-orange-50 dark:bg-orange-900/10">
            <div className={DESKTOP_GRID}>
              {teams.map((teamTimeslot) => (
                <TimeslotTeamCell
                  isByeWeek
                  key={teamTimeslot.id}
                  teamTimeslot={teamTimeslot}
                  doubleHeaderInfo={doubleHeaderInfo}
                />
              ))}
            </div>
          </div>
        </TimeslotSectionCard>
      ))}
    </div>
  );
};

export default React.memo(TimeslotGrouping);
