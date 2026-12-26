import { Crown, GripVertical, Medal, Users } from 'lucide-react';
import React from 'react';

import { cn } from '@/lib/utils';

import { formatEditorPlace } from '../historyPlaces';
import { EditableTeam } from '../hooks/useHistoryEditing';

interface TeamDragOverlayProps {
  team: EditableTeam;
  /** Another team of this division has the same place: "T5". */
  isTied: boolean;
}

/** Floating preview card rendered under the cursor while a team row is being dragged. */
const TeamDragOverlay: React.FC<TeamDragOverlayProps> = ({ team, isTied }) => {
  const winPct =
    team.match_wins + team.match_losses > 0
      ? ((team.match_wins / (team.match_wins + team.match_losses)) * 100).toFixed(0)
      : '0';

  return (
    <div
      className={cn(
        'flex items-center gap-3 p-3 rounded-lg border-2 border-primary',
        'bg-card shadow-2xl pointer-events-none min-w-[280px]',
        'ring-4 ring-primary/20',
        team.champion && 'border-yellow-500',
        team.runner_up && 'border-gray-500'
      )}
    >
      {/* Drag Handle */}
      <div className="p-1 -m-1">
        <GripVertical className="size-4 text-primary" />
      </div>

      {/* Stored place */}
      <div
        className={cn(
          'flex items-center justify-center gap-1 min-w-8 h-7 px-1.5 rounded-md text-sm font-bold',
          team.champion
            ? 'bg-yellow-500 text-gray-950'
            : team.runner_up
              ? 'bg-gray-500 text-white'
              : 'bg-primary text-primary-foreground'
        )}
      >
        {team.champion ? (
          <Crown className="size-4" />
        ) : team.runner_up ? (
          <Medal className="size-4" />
        ) : null}
        <span className="tabular-nums">{formatEditorPlace(team.playoff_rank, isTied)}</span>
      </div>

      {/* Team Info */}
      <div className="flex items-center gap-2 flex-1 min-w-0">
        {team.team_image_url || team.team_logo_url ? (
          <div className="size-7 overflow-hidden bg-muted shrink-0">
            <img
              src={team.team_image_url || team.team_logo_url || ''}
              alt={`${team.team_name} logo`}
              loading="lazy"
              decoding="async"
              className="size-full object-contain"
            />
          </div>
        ) : (
          <div className="size-7 bg-muted flex items-center justify-center shrink-0">
            <Users className="size-4 text-muted-foreground" />
          </div>
        )}
        <span className="font-semibold">{team.team_name}</span>
      </div>

      {/* Record */}
      <div className="text-sm text-muted-foreground whitespace-nowrap">
        {team.match_wins}-{team.match_losses}
        <span className="ml-1 text-xs">({winPct}%)</span>
      </div>
    </div>
  );
};

export default TeamDragOverlay;
