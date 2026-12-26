import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { AnimatePresence } from 'framer-motion';
import React, { useCallback, useMemo } from 'react';

import { cn } from '@/lib/utils';
import { findTiedPlaces } from '@/utils/career/playoffPlace';

import { EditableTeam } from '../hooks/useHistoryEditing';
import DraggableTeamRow from './DraggableTeamRow';
import EditableDivisionHeader from './EditableDivisionHeader';

interface EditableDivisionPanelProps {
  divisionName: string;
  teams: EditableTeam[];
  onRenameDivision: (oldName: string, newName: string) => void;
  onRemoveDivision: (name: string) => boolean;
  existingDivisions: string[];
  isPendingTarget?: boolean;
}

/** A division's droppable panel in history edit mode, listing its draggable team rows. */
const EditableDivisionPanel: React.FC<EditableDivisionPanelProps> = ({
  divisionName,
  teams,
  onRenameDivision,
  onRemoveDivision,
  existingDivisions,
  isPendingTarget = false,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `division-${divisionName}`,
    data: {
      type: 'division',
      divisionName,
    },
  });

  const teamIds = useMemo(() => teams.map((t) => t.team_id), [teams]);
  const tiedPlaces = useMemo(() => findTiedPlaces(teams), [teams]);

  const isEmpty = teams.length === 0;

  const handleRename = useCallback(
    (newName: string) => {
      onRenameDivision(divisionName, newName);
    },
    [divisionName, onRenameDivision]
  );

  const handleRemove = useCallback(() => {
    onRemoveDivision(divisionName);
  }, [divisionName, onRemoveDivision]);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'rounded-xl border-2 border-dashed p-4 transition-all duration-200',
        isOver && 'border-primary bg-primary/5 scale-[1.01]',
        isPendingTarget && !isOver && 'border-primary/50 bg-primary/5',
        !isOver && !isPendingTarget && 'border-muted-foreground/30 bg-card/50',
        isEmpty && 'min-h-[120px]'
      )}
    >
      <EditableDivisionHeader
        divisionName={divisionName}
        teamCount={teams.length}
        onRename={handleRename}
        onRemove={handleRemove}
        canRemove={isEmpty}
        existingDivisions={existingDivisions}
      />

      <SortableContext items={teamIds} strategy={verticalListSortingStrategy}>
        <div className="space-y-2 mt-3">
          <AnimatePresence mode="popLayout">
            {teams.map((team) => (
              <DraggableTeamRow
                key={team.team_id}
                team={team}
                isTied={team.playoff_rank !== null && tiedPlaces.has(team.playoff_rank)}
              />
            ))}
          </AnimatePresence>

          {isEmpty && (
            <div className="text-center py-6 text-muted-foreground text-sm">
              Drag teams here to add them to this division
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
};

export default EditableDivisionPanel;
