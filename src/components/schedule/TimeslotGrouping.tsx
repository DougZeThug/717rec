import { Calendar } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import {
  TimeslotGroupHeader,
  TimeslotMatchRow,
  TimeslotMatchRowMobile,
} from '@/components/schedule/timeslot-grouping/TimeslotGroupBits';
import { useTimeslotGrouping } from '@/components/schedule/timeslot-grouping/useTimeslotGrouping';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { LoadingState } from '@/components/ui/loading-state';
import { TeamLogo } from '@/components/ui/team';
import { cn } from '@/lib/utils';
import { TeamTimeslot } from '@/types';
import { getDivisionBadgeColor } from '@/utils/colors/divisionColors';
import { toTeamSlug } from '@/utils/teamSlug';

interface TimeslotGroupingProps {
  groupedTimeslots: Record<string, TeamTimeslot[]>;
  isLoading: boolean;
  /** The slot named in the address (the one the reader opened last). Opens on arrival. */
  openSlot?: string | null;
  /** Told when the reader opens or closes a slot, so the address can keep it. */
  onSlotToggle?: (timeslot: string, open: boolean) => void;
}

interface ByeWeekDesktopRowProps {
  teamTimeslot: TeamTimeslot;
  teamIndex: number;
}

/** Desktop row for a team on a bye: logo, team link, division badge, "not playing" note. */
const ByeWeekDesktopRow = ({ teamTimeslot, teamIndex }: ByeWeekDesktopRowProps) => (
  <div
    className={cn(
      'flex items-center justify-between p-3',
      teamIndex % 2 === 1 && 'bg-orange-100/50 dark:bg-orange-800/10',
      'hover:bg-orange-100 dark:hover:bg-orange-800/20',
      'transition-colors duration-150',
      'touch-manipulation'
    )}
  >
    <div className="flex items-center min-w-0 flex-1 gap-6">
      <div className="shrink-0">
        <TeamLogo
          imageUrl={teamTimeslot.teams?.image_url || teamTimeslot.teams?.logo_url}
          teamName={teamTimeslot.teams?.name || 'Unknown Team'}
          teamId={teamTimeslot.team_id}
          size="sm"
          clickable
        />
      </div>
      <div className="flex flex-col min-w-0">
        {teamTimeslot.teams?.name ? (
          <Link
            to={`/teams/${toTeamSlug(teamTimeslot.teams.name)}`}
            className="font-medium text-base truncate hover:underline transition-colors duration-200 text-orange-800 dark:text-orange-200"
          >
            {teamTimeslot.teams.name}
          </Link>
        ) : (
          <span className="text-muted-foreground truncate">Unknown Team</span>
        )}
        <span className="text-xs text-primary-text">Not playing this week</span>
      </div>
    </div>

    {teamTimeslot.teams?.divisionName && (
      <Badge
        tone="outline"
        className={cn(
          'ml-2 text-xs font-medium px-2.5 py-0.5 shrink-0',
          getDivisionBadgeColor(teamTimeslot.teams.divisionName)
        )}
      >
        {teamTimeslot.teams.divisionName}
      </Badge>
    )}
  </div>
);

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
  openSlot = null,
  onSlotToggle,
}) => {
  const {
    regularTimeslots,
    byeWeekTimeslots,
    doubleHeaderInfo,
    expandedTimeslots,
    toggleTimeslot,
  } = useTimeslotGrouping(groupedTimeslots, openSlot);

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
            <div className="divide-y divide-border">
              {teams.map((teamTimeslot, teamIndex) => (
                <TimeslotMatchRow
                  key={teamTimeslot.id}
                  teamTimeslot={teamTimeslot}
                  teamIndex={teamIndex}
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
            <div className="divide-y divide-orange-200 dark:divide-orange-700/50">
              {teams.map((teamTimeslot, teamIndex) => (
                <ByeWeekDesktopRow
                  key={teamTimeslot.id}
                  teamTimeslot={teamTimeslot}
                  teamIndex={teamIndex}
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
