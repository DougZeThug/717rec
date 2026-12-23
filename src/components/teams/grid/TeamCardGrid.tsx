import { Edit, ExternalLink, MoreHorizontal, Trash2 } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EntityCard } from '@/components/ui/entity-card';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import { Team } from '@/types';
import { formatPowerScore } from '@/utils/powerScore/formatPowerScore';
import { toTeamSlug } from '@/utils/teamSlug';

import { LastSeasonValue } from '../shared/LastSeasonValue';
import { type LastSeasonRecord, useLastSeasonRecord } from '../shared/useLastSeasonRecord';

interface TeamCardGridProps {
  team: Team;
  onDelete?: (id: string) => void;
  onEdit?: (team: Team) => void;
}

// Badge variant derived from the (case-insensitive) division name.
const divisionBadgeVariant = (divisionName: string) => {
  const lower = divisionName.toLowerCase();
  if (lower.includes('hidden')) return 'secondary';
  if (lower.includes('competitive')) return 'competitive';
  if (lower.includes('intermediate')) return 'intermediate';
  return 'recreational';
};

const TeamCardTitle: React.FC<{ team: Team; isMobile: boolean }> = ({ team, isMobile }) => (
  // py-1.5 with -my-1.5 keeps the card layout still; hit-area-44 makes the tap area
  // 44px tall (it was about 25px on a phone) without changing how it looks.
  <Link
    to={`/teams/${toTeamSlug(team.name)}`}
    className="hit-area-44 hover:underline flex-1 min-w-0 py-1.5 -my-1.5"
  >
    {/* A long name wraps to two lines instead of being cut to one; a long
        unbroken name breaks anywhere rather than running out of the card. */}
    <h3
      className={cn(
        'paper-title font-bebas font-normal uppercase tracking-wide line-clamp-2 [overflow-wrap:anywhere] text-foreground',
        isMobile ? 'text-sm' : 'text-base sm:text-lg'
      )}
      title={team.name}
    >
      {team.name}
    </h3>
  </Link>
);

interface TeamCardMenuProps {
  team: Team;
  onEdit?: (team: Team) => void;
  onDelete?: (id: string) => void;
  isAdminAccessGranted: boolean;
}

// Dropdown menu items (kept separate so the menu's JSX tree stays shallow).
const TeamCardMenuActions: React.FC<TeamCardMenuProps> = ({
  team,
  onEdit,
  onDelete,
  isAdminAccessGranted,
}) => {
  return (
    <>
      {isAdminAccessGranted && onEdit && (
        <DropdownMenuItem onClick={() => onEdit(team)} className="cursor-pointer">
          <Edit className="mr-2 size-4" /> Edit
        </DropdownMenuItem>
      )}
      {isAdminAccessGranted && onDelete && (
        <DropdownMenuItem
          onClick={() => onDelete(team.id)}
          // No focus:text-destructive-text: on paper a focused row is cream on ink.
          className="text-destructive-text cursor-pointer"
        >
          <Trash2 className="mr-2 size-4" /> Delete
        </DropdownMenuItem>
      )}
      <DropdownMenuItem asChild>
        <Link to={`/teams/${toTeamSlug(team.name)}`}>
          <ExternalLink className="mr-2 size-4" /> View Details
        </Link>
      </DropdownMenuItem>
    </>
  );
};

const TeamCardMenu: React.FC<TeamCardMenuProps> = (props) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 -mt-1 -mr-1 text-muted-foreground hover:text-foreground hover:bg-muted"
      >
        <MoreHorizontal size={16} />
        <span className="sr-only">Open menu</span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-[160px]">
      <TeamCardMenuActions {...props} />
    </DropdownMenuContent>
  </DropdownMenu>
);

const TeamCardStats: React.FC<{ team: Team; record: LastSeasonRecord | null }> = ({
  team,
  record,
}) => (
  // mt-auto: the stats sit at the foot of the card, level with the next card's
  // even when one name takes two lines.
  <div className="mt-auto flex flex-col">
    {team.divisionName && (
      <Badge
        variant={divisionBadgeVariant(team.divisionName)}
        className={cn(
          'paper-tag self-start mb-2 font-inter uppercase text-xs tracking-widest',
          team.divisionName.toLowerCase().includes('hidden') &&
            'bg-muted text-muted-foreground border-muted'
        )}
      >
        {team.divisionName}
      </Badge>
    )}

    <dl className="grid grid-cols-2 gap-1 font-inter text-xs">
      {record ? (
        // Last season: its name over the record and the Power Score together,
        // so an old score never reads as a current one.
        <div className="paper-stat p-1.5 col-span-full">
          <dt className="text-muted-foreground">{record.kicker}</dt>
          <dd className="flex flex-wrap items-baseline justify-between gap-x-3">
            <LastSeasonValue record={record} className="text-sm" skeletonClassName="h-5 w-10" />
            {record.power && (
              <span>
                <span className="text-muted-foreground">Power</span>{' '}
                <span className="font-mono text-sm">{record.power}</span>
              </span>
            )}
          </dd>
        </div>
      ) : (
        <>
          <div className="paper-stat p-1.5">
            <dt className="text-muted-foreground">Record</dt>
            <dd className="font-mono text-sm">
              {team.wins}-{team.losses}
            </dd>
          </div>
          {team.power_score !== null && team.power_score !== undefined && (
            <div className="paper-stat p-1.5">
              <dt className="text-muted-foreground">Power</dt>
              <dd className="font-mono text-sm">{formatPowerScore(team.power_score)}</dd>
            </div>
          )}
        </>
      )}
    </dl>
  </div>
);

// Phone: the record alone. Last season takes two lines (season over record),
// loaded or not, so the card does not grow when the read answers.
const TeamCardPhoneRecord: React.FC<{ team: Team; record: LastSeasonRecord | null }> = ({
  team,
  record,
}) =>
  record ? (
    <div className="mt-auto flex flex-col text-xs text-muted-foreground">
      <span>{record.kicker}</span>
      <LastSeasonValue record={record} skeletonClassName="h-4 w-10" />
    </div>
  ) : (
    <span className="mt-auto text-xs text-muted-foreground font-mono">
      {team.wins}-{team.losses}
    </span>
  );

export const TeamCardGrid: React.FC<TeamCardGridProps> = ({ team, onDelete, onEdit }) => {
  const { isAdminAccessGranted } = useAdminAccess();
  const isMobile = useIsMobile();
  // Null when the team has a result this season; else its last season.
  const record = useLastSeasonRecord(team);

  return (
    <EntityCard
      division={team.divisionName ?? undefined}
      className="paper-panel paper-box flex flex-col"
    >
      {/* The name link below is the card's one tab stop; this is a larger tap
          target for the same page. */}
      <Link
        to={`/teams/${toTeamSlug(team.name)}`}
        tabIndex={-1}
        aria-hidden="true"
        className={cn('flex justify-center', isMobile ? 'h-20 p-1' : 'h-24 p-2')}
      >
        {/* The shared logo: a team with no picture, or one that fails to load,
            shows its initials, so a tile is never blank. */}
        <div className="h-full aspect-square">
          <TeamLogo
            imageUrl={team.imageUrl || team.logoUrl}
            teamName={team.name}
            size="fill"
            decorative
            loading="lazy"
          />
        </div>
      </Link>

      <div className={cn('flex flex-col grow', isMobile ? 'p-1.5' : 'p-2 sm:p-3')}>
        <div className="flex justify-between items-start">
          <TeamCardTitle team={team} isMobile={isMobile} />

          {!isMobile && (
            <TeamCardMenu
              team={team}
              onEdit={onEdit}
              onDelete={onDelete}
              isAdminAccessGranted={isAdminAccessGranted}
            />
          )}
        </div>

        {/* Mobile: Single line of info (record only), at the foot of the card */}
        {isMobile ? (
          <TeamCardPhoneRecord team={team} record={record} />
        ) : (
          <TeamCardStats team={team} record={record} />
        )}
      </div>
    </EntityCard>
  );
};
