import { m } from 'framer-motion';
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
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { cn } from '@/lib/utils';
import { Team } from '@/types';
import { formatPowerScore, getPowerScoreColor, getSosColor } from '@/utils/colors';
import { toTeamSlug } from '@/utils/teamSlug';

import { LastSeasonValue } from '../shared/LastSeasonValue';
import { PlayerChip } from '../shared/PlayerChip';
import { type LastSeasonRecord, useLastSeasonRecord } from '../shared/useLastSeasonRecord';

interface TeamCardListProps {
  team: Team;
  onDelete?: (id: string) => void;
  onEdit?: (team: Team) => void;
}

interface TeamCardMenuProps {
  team: Team;
  canManage: boolean;
  onEdit?: (team: Team) => void;
  onDelete?: (id: string) => void;
}

const ViewDetailsMenuItem: React.FC<{ teamName: string }> = ({ teamName }) => (
  <DropdownMenuItem asChild>
    <Link to={`/teams/${toTeamSlug(teamName)}`}>
      <ExternalLink className="mr-2 size-4" /> View Details
    </Link>
  </DropdownMenuItem>
);

// "..." menu: edit and delete for admins, view details for everyone
const TeamCardMenu: React.FC<TeamCardMenuProps> = ({ team, canManage, onEdit, onDelete }) => {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="hit-area-44 size-9 -mt-1 -mr-1 shrink-0 text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-white/10"
        >
          <MoreHorizontal size={18} />
          {/* The team name tells one row's menu from the next. */}
          <span className="sr-only">{`More for ${team.name}`}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[200px]">
        {canManage && onEdit && (
          <DropdownMenuItem onClick={() => onEdit(team)} className="cursor-pointer">
            <Edit className="mr-2 size-4" /> Edit
          </DropdownMenuItem>
        )}
        {canManage && onDelete && (
          <DropdownMenuItem
            onClick={() => onDelete(team.id)}
            // No focus:text-destructive-text: on paper a focused row is cream on ink.
            className="text-destructive-text cursor-pointer"
          >
            <Trash2 className="mr-2 size-4" /> Delete
          </DropdownMenuItem>
        )}
        <ViewDetailsMenuItem teamName={team.name} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

// Team name (links to details) beside the "..." menu
const TeamCardHeader: React.FC<TeamCardMenuProps> = ({ team, canManage, onEdit, onDelete }) => (
  <div className="flex justify-between items-start gap-2">
    {/* hit-area-44: a 44px tap area without changing how the name looks. */}
    <Link to={`/teams/${toTeamSlug(team.name)}`} className="hit-area-44 min-w-0 hover:underline">
      <h3
        className={cn(
          'paper-title font-bebas font-normal uppercase tracking-wide text-xl sm:text-2xl md:text-3xl',
          '[overflow-wrap:anywhere] text-foreground'
        )}
      >
        {team.name}
      </h3>
    </Link>

    <TeamCardMenu team={team} canManage={canManage} onEdit={onEdit} onDelete={onDelete} />
  </div>
);

interface TeamCardStatsProps {
  team: Team;
  powerScoreColor: string;
  sosColor: string;
  /** Last season, for a team with no result this season; else null. */
  record: LastSeasonRecord | null;
}

// One figure: a small caps label, then its value on the same line, so a row
// stays short. The values line up at the right edge of each column. A figure
// shown alone (last season) takes the whole line, so "13–4" never breaks.
// When the figures box is under 14.375rem (230 px: its width on a 360 px phone
// at normal text) a half-width column is too narrow for a label and a value
// such as "19 - 12" side by side, so the value goes under its label there. The
// box is measured, not the screen, so this also holds with large text.
const Stat: React.FC<{ label: string; alone?: boolean; children: React.ReactNode }> = ({
  label,
  alone = false,
  children,
}) => (
  <div
    className={cn(
      'min-w-0',
      alone
        ? 'flex items-baseline gap-2 col-span-full'
        : 'flex flex-col @min-[14.375rem]:flex-row @min-[14.375rem]:items-baseline @min-[14.375rem]:justify-between @min-[14.375rem]:gap-2'
    )}
  >
    <dt className="paper-caps font-inter uppercase text-2xs tracking-widest text-muted-foreground">
      {label}
    </dt>
    <dd className="font-mono tabular-nums whitespace-nowrap text-sm sm:text-base text-foreground">
      {children}
    </dd>
  </div>
);

const TeamCardStats: React.FC<TeamCardStatsProps> = ({
  team,
  powerScoreColor,
  sosColor,
  record,
}) => {
  const played = (team.wins || 0) + (team.losses || 0) > 0;
  return (
    <dl className="@container grid grid-cols-2 md:grid-cols-4 gap-x-4 md:gap-x-6 gap-y-0.5">
      {record ? (
        <Stat label={record.kicker} alone>
          <LastSeasonValue record={record} skeletonClassName="h-5 w-12" />
        </Stat>
      ) : (
        <Stat label="Record">{`${team.wins}-${team.losses}`}</Stat>
      )}

      {/* No result this season: last season alone. This season's games, Power
          Score and SOS would only be a row of dashes. */}
      {!record && (
        <>
          <Stat label="Games">{`${team.game_wins ?? 0} - ${team.game_losses ?? 0}`}</Stat>
          <Stat label="Power Score">
            <span className={powerScoreColor}>{formatPowerScore(team.power_score)}</span>
          </Stat>
          <Stat label="SOS">
            <span className={played ? sosColor : 'text-muted-foreground'}>
              {played ? team.sos?.toFixed(3) || '—' : '—'}
            </span>
          </Stat>
        </>
      )}
    </dl>
  );
};

export const TeamCardList: React.FC<TeamCardListProps> = ({ team, onDelete, onEdit }) => {
  const { isAdminAccessGranted } = useAdminAccess();
  const powerScoreColor = getPowerScoreColor(team.power_score);
  const sosColor = getSosColor(team.sos);
  const record = useLastSeasonRecord(team);

  return (
    <m.div
      className={cn(
        'paper-panel paper-box team-list-card border rounded-xl overflow-hidden h-full font-inter shadow-xs',
        'bg-card text-foreground border-border'
      )}
      whileHover={{ scale: 1.01, y: -2 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
    >
      {/* A compact row: the square logo beside the name, division, figures
          and players, so about four rows fit on a phone screen. The grid view
          keeps the large art. */}
      <div className="flex flex-wrap h-full">
        {/* The name link below is the row's one tab stop; this is a larger
            tap target for the same page. */}
        <Link
          to={`/teams/${toTeamSlug(team.name)}`}
          tabIndex={-1}
          aria-hidden="true"
          className={cn(
            'paper-flat paper-clear team-list-card-image shrink-0 w-24 sm:w-32 md:w-40 flex items-center justify-center p-2 md:p-3',
            'bg-gradient-to-br from-blue-50/30 via-white to-orange-50/20 dark:from-gray-800/60 dark:via-black/40 dark:to-gray-800/50'
          )}
        >
          {/* The shared logo: a team with no logo shows its initials, sized
              to this square, not "No Team Image" in small type. */}
          <div className="w-full aspect-square">
            <TeamLogo
              imageUrl={team.imageUrl || team.logoUrl}
              teamName={team.name}
              size="fill"
              decorative
              loading="lazy"
            />
          </div>
        </Link>

        <div className="flex flex-col grow basis-[min(10rem,100%)] min-w-0 gap-1.5 sm:gap-2 p-3 md:p-4">
          <TeamCardHeader
            team={team}
            canManage={isAdminAccessGranted}
            onEdit={onEdit}
            onDelete={onDelete}
          />

          {team.divisionName && (
            <Badge
              variant={
                team.divisionName.toLowerCase().includes('hidden')
                  ? 'secondary'
                  : team.divisionName.toLowerCase().includes('competitive')
                    ? 'competitive'
                    : team.divisionName.toLowerCase().includes('intermediate')
                      ? 'intermediate'
                      : 'recreational'
              }
              className={`paper-tag self-start font-inter uppercase text-2xs sm:text-xs tracking-widest ${
                team.divisionName.toLowerCase().includes('hidden')
                  ? 'bg-muted text-muted-foreground border-muted'
                  : ''
              }`}
            >
              {team.divisionName}
            </Badge>
          )}

          <TeamCardStats
            team={team}
            powerScoreColor={powerScoreColor}
            sosColor={sosColor}
            record={record}
          />

          <div className="flex flex-wrap gap-1.5 mt-auto">
            {team.players && team.players.length > 0 ? (
              team.players.map((player, index, players) => {
                const occurrence = players.slice(0, index).filter((p) => p === player).length;
                const key = occurrence === 0 ? player : `${player}#${occurrence}`;
                return <PlayerChip key={key} playerName={player} />;
              })
            ) : (
              <span className="text-xs text-muted-foreground">No players</span>
            )}
          </div>
        </div>
      </div>
    </m.div>
  );
};
