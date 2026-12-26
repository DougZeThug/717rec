import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { m } from 'framer-motion';
import { Crown, GripVertical, Medal, Users } from 'lucide-react';
import React from 'react';

import { animatedStart } from '@/lib/motionFeaturesLoaded';
import { cn } from '@/lib/utils';

import { formatEditorPlace } from '../historyPlaces';
import { EditableTeam } from '../hooks/useHistoryEditing';

interface DraggableTeamRowProps {
  team: EditableTeam;
  /** Another team of this division has the same place: "T5". */
  isTied: boolean;
}

// Larger drag handle with better touch target

const DraggableTeamRow: React.FC<DraggableTeamRowProps> = ({ team, isTied }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } =
    useSortable({
      id: team.team_id,
      data: {
        type: 'team',
        team,
        divisionName: team.division_name,
      },
    });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const winPct =
    team.match_wins + team.match_losses > 0
      ? ((team.match_wins / (team.match_wins + team.match_losses)) * 100).toFixed(0)
      : '0';

  return (
    <m.div
      ref={setNodeRef}
      style={style}
      initial={animatedStart({ opacity: 0, y: 10 })}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className={cn(
        'flex items-center gap-3 p-3 rounded-lg border transition-all duration-200',
        'bg-card hover:bg-muted/50',
        isDragging && 'opacity-30 shadow-none',
        isOver && !isDragging && 'border-primary/50 bg-primary/5',
        'cursor-grab active:cursor-grabbing',
        team.champion && 'border-yellow-400/50 bg-yellow-50/50 dark:bg-yellow-900/10',
        team.runner_up && 'border-gray-400/50 bg-muted/50'
      )}
    >
      {/* Drag Handle - Larger touch target */}
      <div
        {...attributes}
        {...listeners}
        className="touch-none p-2 -m-1 rounded-md hover:bg-muted-foreground/20 active:bg-primary/20 transition-colors cursor-grab active:cursor-grabbing"
        aria-label="Drag to reorder"
      >
        <GripVertical className="size-5 text-muted-foreground" />
      </div>

      {/* Stored place */}
      <div
        className={cn(
          'flex items-center justify-center gap-1 min-w-8 h-7 px-1.5 rounded-md text-sm font-bold',
          team.champion
            ? 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400'
            : team.runner_up
              ? 'bg-gray-500/20 text-muted-foreground'
              : 'bg-primary/10 text-primary-text'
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
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
        ) : (
          <div className="size-7 bg-muted flex items-center justify-center shrink-0">
            <Users className="size-4 text-muted-foreground" />
          </div>
        )}
        <span className="font-medium truncate">{team.team_name}</span>
      </div>

      {/* Record */}
      <div className="text-sm text-muted-foreground whitespace-nowrap">
        {team.match_wins}-{team.match_losses}
        <span className="ml-1 text-xs">({winPct}%)</span>
      </div>
    </m.div>
  );
};

export default DraggableTeamRow;
