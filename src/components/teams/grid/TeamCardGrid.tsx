import { Edit, ExternalLink, MoreHorizontal, Trash2 } from 'lucide-react';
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
import { EntityCard } from '@/components/ui/entity-card';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useIsMobile } from '@/hooks/useMobile';
import { useSeasonalTheme, useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { Team } from '@/types';
import { formatPowerScore } from '@/utils/powerScore/formatPowerScore';
import { toTeamSlug } from '@/utils/teamSlug';

import { TeamImage } from '../shared/TeamImage';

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
  // py-1.5 with -my-1.5: the link is 32px tall to tap (it was 20px) and the card layout does not move.
  <Link
    to={`/teams/${toTeamSlug(team.name)}`}
    className="hover:underline flex-1 min-w-0 py-1.5 -my-1.5"
  >
    <h3
      className={cn(
        'paper-title font-bebas font-normal uppercase tracking-wide truncate text-foreground',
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
  // On paper a focused row is cream on ink, so the red is for winter only.
  const paper = !useSeasonalThemeBase().isWinterTheme;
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
          className={cn(
            'text-destructive-text',
            !paper && 'focus:text-destructive-text',
            'cursor-pointer'
          )}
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

const TeamCardStats: React.FC<{ team: Team; isWinterTheme: boolean }> = ({
  team,
  isWinterTheme,
}) => (
  <>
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

    <div className="grid grid-cols-2 gap-1 text-xs">
      <div
        className={cn(
          'paper-stat rounded p-1.5',
          isWinterTheme
            ? 'bg-white/5 border border-frost-border/20'
            : 'bg-gradient-to-br from-white via-blue-50/20 to-blue-50/40 dark:from-gray-800/90 dark:to-gray-900/80 dark:via-none'
        )}
      >
        <div className="text-xs text-muted-foreground uppercase">Record</div>
        <span className="font-mono text-sm">
          {team.wins}-{team.losses}
        </span>
      </div>
      <div
        className={cn(
          'paper-stat rounded p-1.5',
          isWinterTheme
            ? 'bg-white/5 border border-frost-border/20'
            : 'bg-gradient-to-br from-white via-white to-orange-50/30 dark:from-gray-800/90 dark:to-gray-900/80 dark:via-none'
        )}
      >
        <div className="text-xs text-muted-foreground uppercase">Power</div>
        <span className="font-mono text-sm">{formatPowerScore(team.power_score)}</span>
      </div>
    </div>
  </>
);

export const TeamCardGrid: React.FC<TeamCardGridProps> = ({ team, onDelete, onEdit }) => {
  const { isAdminAccessGranted } = useAdminAccess();
  const isMobile = useIsMobile();
  const { isWinterTheme } = useSeasonalTheme();

  const headerGradient = isWinterTheme
    ? 'bg-transparent'
    : 'bg-gradient-to-br from-blue-500/6 via-muted to-orange-500/5';
  const contentGradient = isWinterTheme ? 'bg-transparent' : 'bg-gradient-to-br from-muted to-card';

  return (
    <EntityCard division={team.divisionName ?? undefined} className="paper-panel paper-box">
      <Link to={`/teams/${toTeamSlug(team.name)}`} className="block">
        <div
          className={cn(
            'paper-flat paper-clear relative flex items-center justify-center overflow-hidden',
            isMobile ? 'h-20 p-4' : 'h-24 p-3',
            headerGradient
          )}
        >
          <TeamImage
            imageUrl={team.imageUrl || team.logoUrl}
            teamName={team.name}
            size="sm"
            className={cn('object-contain w-auto', isMobile ? 'max-h-12' : 'max-h-20')}
          />
        </div>
      </Link>

      <div
        className={cn(
          'paper-flat paper-clear flex flex-col grow',
          isMobile ? 'p-1.5' : 'p-2 sm:p-3',
          contentGradient
        )}
      >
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

        {/* Mobile: Single line of info (record only) */}
        {isMobile ? (
          <span className="text-xs text-muted-foreground font-mono">
            {team.wins}-{team.losses}
          </span>
        ) : (
          <TeamCardStats team={team} isWinterTheme={isWinterTheme} />
        )}
      </div>
    </EntityCard>
  );
};
