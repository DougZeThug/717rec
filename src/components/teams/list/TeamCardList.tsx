import { m } from 'framer-motion';
import { Edit, ExternalLink, MoreHorizontal, Trash2, Trophy, X } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useSeasonalTheme, useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { Team } from '@/types';
import { formatPowerScore, getPowerScoreColor, getSosColor } from '@/utils/colors';
import { toTeamSlug } from '@/utils/teamSlug';

import { PlayerChip } from '../shared/PlayerChip';
import { StatBlock } from '../shared/StatBlock';
import { TeamImage } from '../shared/TeamImage';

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
  // On paper a focused row is cream on ink, so the red is for winter only.
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 -mt-1 text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-white/10"
        >
          <MoreHorizontal size={18} />
          <span className="sr-only">Open menu</span>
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
            className={cn(
              'text-destructive-text',
              !paper && 'focus:text-destructive-text',
              'cursor-pointer'
            )}
          >
            <Trash2 className="mr-2 size-4" /> Delete
          </DropdownMenuItem>
        )}
        <ViewDetailsMenuItem teamName={team.name} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

interface TeamCardHeaderProps extends TeamCardMenuProps {
  isWinterTheme: boolean;
}

// Team name (links to details) beside the "..." menu
const TeamCardHeader: React.FC<TeamCardHeaderProps> = ({
  team,
  canManage,
  isWinterTheme,
  onEdit,
  onDelete,
}) => (
  <div className="flex justify-between items-start mb-3">
    <Link to={`/teams/${toTeamSlug(team.name)}`} className="hover:underline">
      <h3
        className={cn(
          'paper-title font-bebas font-normal uppercase tracking-wide text-2xl md:text-3xl',
          isWinterTheme ? 'text-[hsl(var(--foreground))]' : 'text-foreground'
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
}

const TeamCardStats: React.FC<TeamCardStatsProps> = ({ team, powerScoreColor, sosColor }) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4 text-sm">
    <StatBlock
      label="Record"
      value={
        <div className="flex items-center gap-1 font-mono text-lg justify-end">
          <Trophy size={14} className="text-emerald-400" /> {team.wins}
          <span className="mx-1">-</span>
          <X size={14} className="text-rose-400" /> {team.losses}
        </div>
      }
    />

    <StatBlock
      label="Games"
      value={
        <span className="font-mono text-lg justify-end flex">
          {team.game_wins ?? 0} - {team.game_losses ?? 0}
        </span>
      }
    />

    <StatBlock
      label="Power Score"
      value={
        <span className={`font-mono text-lg justify-end flex ${powerScoreColor}`}>
          {formatPowerScore(team.power_score)}
        </span>
      }
    />

    <StatBlock
      label="SOS"
      value={
        <span
          className={`font-mono text-lg justify-end flex ${(team.wins || 0) + (team.losses || 0) > 0 ? sosColor : 'text-muted-foreground'}`}
        >
          {(team.wins || 0) + (team.losses || 0) > 0 ? team.sos?.toFixed(3) || '—' : '—'}
        </span>
      }
    />
  </div>
);

export const TeamCardList: React.FC<TeamCardListProps> = ({ team, onDelete, onEdit }) => {
  const { isAdminAccessGranted } = useAdminAccess();
  const { isWinterTheme } = useSeasonalTheme();
  const powerScoreColor = getPowerScoreColor(team.power_score);
  const sosColor = getSosColor(team.sos);

  return (
    <m.div
      className={cn(
        'paper-panel paper-box team-list-card border rounded-xl overflow-hidden h-full font-inter shadow-xs',
        isWinterTheme
          ? 'winter-card-surface border-frost-border/30'
          : 'bg-card text-foreground border-border'
      )}
      whileHover={{ scale: 1.01, y: -2 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
    >
      <div className="flex flex-col md:flex-row h-full">
        <Link
          to={`/teams/${toTeamSlug(team.name)}`}
          className={cn(
            'paper-flat paper-clear team-list-card-image w-full md:w-[220px] lg:w-[240px] h-[200px] md:h-auto flex items-center justify-center p-4',
            isWinterTheme
              ? 'bg-white/5'
              : 'bg-gradient-to-br from-blue-50/30 via-white to-orange-50/20 dark:from-gray-800/60 dark:via-black/40 dark:to-gray-800/50'
          )}
        >
          <TeamImage
            imageUrl={team.imageUrl || team.logoUrl}
            teamName={team.name}
            size="lg"
            className="max-h-[180px] w-full object-contain"
          />
        </Link>

        <div className="flex flex-col grow p-5">
          <TeamCardHeader
            team={team}
            canManage={isAdminAccessGranted}
            isWinterTheme={isWinterTheme}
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
              className={`paper-tag mb-4 self-start font-inter uppercase text-xs tracking-widest ${
                team.divisionName.toLowerCase().includes('hidden')
                  ? 'bg-muted text-muted-foreground border-muted'
                  : ''
              }`}
            >
              {team.divisionName}
            </Badge>
          )}

          <TeamCardStats team={team} powerScoreColor={powerScoreColor} sosColor={sosColor} />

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
