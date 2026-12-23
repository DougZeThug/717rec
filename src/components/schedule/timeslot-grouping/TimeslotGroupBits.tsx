import { Calendar, ChevronDown, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';

import { Badge } from '@/components/ui/badge';
import { TeamLogo } from '@/components/ui/team';
import { cn } from '@/lib/utils';
import { TeamTimeslot } from '@/types';
import { getDivisionBadgeColor } from '@/utils/colors/divisionColors';
import { toTeamSlug } from '@/utils/teamSlug';

export const TimeslotGroupHeader = ({
  timeslot,
  teamCount,
  expanded,
  isByeWeek = false,
}: {
  timeslot: string;
  teamCount: number;
  expanded: boolean;
  isByeWeek?: boolean;
}) => (
  <div
    className={cn(
      isByeWeek ? 'bg-orange-600' : 'bg-cornhole-navy',
      'paper-band text-white px-4 py-3 font-medium',
      isByeWeek && 'paper-band-bye',
      isByeWeek
        ? 'bg-gradient-to-r from-orange-600 to-orange-600/90'
        : 'bg-gradient-to-r from-cornhole-navy to-cornhole-navy/90',
      'flex justify-between items-center cursor-pointer min-h-[44px]'
    )}
  >
    <div className="flex items-center gap-2">
      {isByeWeek && <Calendar className="size-4" />}
      {isByeWeek ? 'BYE WEEK' : timeslot}
      <Badge variant="outline" tone="keep" className="bg-white/10 text-white ml-2">
        {teamCount} {teamCount === 1 ? 'team' : 'teams'}
      </Badge>
    </div>
    {expanded ? (
      <ChevronDown className="size-4 text-white/80" />
    ) : (
      <ChevronRight className="size-4 text-white/80" />
    )}
  </div>
);

const DoubleHeaderPill = ({
  teamId,
  isDoubleHeader,
  doubleHeaderInfo,
}: {
  teamId: string;
  isDoubleHeader: boolean;
  doubleHeaderInfo?: Map<string, string[]>;
}) => {
  if (!isDoubleHeader || !doubleHeaderInfo?.has(teamId)) return null;
  const slots = doubleHeaderInfo.get(teamId) ?? [];
  return (
    <Badge variant="doubleHeader" className="text-xs leading-tight px-1.5 py-0.5 mt-0.5">
      {slots.length > 2 ? 'TH' : 'DH'} {slots.join('/')}
    </Badge>
  );
};

export const TimeslotMatchRowMobile = ({
  teamTimeslot,
  isByeWeek,
  doubleHeaderInfo,
}: {
  teamTimeslot: TeamTimeslot;
  isByeWeek?: boolean;
  doubleHeaderInfo?: Map<string, string[]>;
}) => {
  const teamName = teamTimeslot.teams?.name;
  const cardClass = cn(
    'flex flex-col items-center gap-1.5 p-3 rounded-lg border',
    isByeWeek
      ? 'border-orange-200 dark:border-orange-700 bg-card hover:bg-orange-100/50 dark:hover:bg-orange-800/20'
      : 'bg-card hover:bg-accent/50 border-border',
    'transition-colors duration-150 touch-manipulation'
  );
  const content = (
    <>
      <TeamLogo
        imageUrl={teamTimeslot.teams?.image_url || teamTimeslot.teams?.logo_url}
        teamName={teamName || 'Unknown Team'}
        size="sm"
        decorative
      />
      <span className="font-bold text-xs uppercase text-center leading-tight line-clamp-2">
        {teamName || 'Unknown'}
      </span>
      {teamTimeslot.teams?.divisionName && (
        <Badge
          tone="outline"
          className={cn(
            'text-xs font-medium px-2 py-0',
            getDivisionBadgeColor(teamTimeslot.teams.divisionName)
          )}
        >
          {teamTimeslot.teams.divisionName}
        </Badge>
      )}
      <DoubleHeaderPill
        teamId={teamTimeslot.team_id}
        isDoubleHeader={teamTimeslot.is_double_header}
        doubleHeaderInfo={doubleHeaderInfo}
      />
    </>
  );

  if (!teamName) return <div className={cardClass}>{content}</div>;
  return (
    <Link to={`/teams/${toTeamSlug(teamName)}`} className={cardClass}>
      {content}
    </Link>
  );
};

/** "8:30 PM" on one line: the badge may only break between two times. */
const unbroken = (time: string) => time.replaceAll(' ', '\u00A0');

/**
 * One team of a start time from md up, in the grid. Its neighbours are only the
 * next names: the match-ups are not known when the timeslots are posted. The
 * name's link covers the whole box, so a press anywhere opens the team page.
 */
export const TimeslotTeamCell = ({
  teamTimeslot,
  isByeWeek = false,
  doubleHeaderInfo,
}: {
  teamTimeslot: TeamTimeslot;
  isByeWeek?: boolean;
  doubleHeaderInfo: Map<string, string[]>;
}) => {
  const teamName = teamTimeslot.teams?.name;
  const startTimes = teamTimeslot.is_double_header
    ? doubleHeaderInfo.get(teamTimeslot.team_id)
    : undefined;

  const hoverTint = isByeWeek
    ? 'hover:bg-orange-100/50 dark:hover:bg-orange-800/20'
    : 'hover:bg-accent';

  return (
    <div
      className={cn(
        'relative flex min-h-11 min-w-0 items-center gap-3 border bg-card p-3',
        isByeWeek ? 'border-orange-200 dark:border-orange-700' : 'border-border',
        teamName && hoverTint
      )}
    >
      <TeamLogo
        imageUrl={teamTimeslot.teams?.image_url || teamTimeslot.teams?.logo_url}
        teamName={teamName || 'Unknown Team'}
        size="sm"
        decorative
      />
      <div className="flex min-w-0 flex-col items-start gap-1">
        {teamName ? (
          <Link
            to={`/teams/${toTeamSlug(teamName)}`}
            className={cn(
              'max-w-full font-medium text-base wrap-break-word hover:underline',
              'after:absolute after:inset-0',
              // The focus ring goes round the box, not only round the name.
              'focus-visible:outline-hidden focus-visible:after:outline-2 focus-visible:after:outline-ring',
              isByeWeek ? 'text-orange-800 dark:text-orange-200' : 'text-foreground'
            )}
          >
            {teamName}
          </Link>
        ) : (
          <span className="text-muted-foreground">Unknown Team</span>
        )}
        {isByeWeek && <span className="text-xs text-primary-text">Not playing this week</span>}
        {startTimes && (
          <Badge variant="doubleHeader" className="max-w-full text-xs whitespace-normal">
            {startTimes.length > 2 ? 'Triple Header' : 'Double Header'} (
            {startTimes.map(unbroken).join(' & ')})
          </Badge>
        )}
      </div>
    </div>
  );
};
