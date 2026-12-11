import {
  closestCenter,
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { AlertTriangle, Loader2 } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { BracketState } from '@/constants/brackets';
import { useUpdateSeeding } from '@/hooks/playoffs/useUpdateSeeding';
import { useToast } from '@/hooks/useToast';
import type { PlayoffMatch } from '@/types/playoffTypes';
import { hasPlayStarted } from '@/utils/playoffs/playoffUtils';

import { DragOverlayItem } from './form/bracket-teams/components/DragOverlayItem';
import { SortableTeamItem } from './form/bracket-teams/components/SortableTeamItem';

interface Participant {
  id: number;
  name: string;
  position: number | null;
  team_id?: string | null;
}

interface SeedingUpdateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bracketId: string;
  bracketName: string;
  currentParticipants: Participant[];
  bracketState: BracketState;
  /**
   * The bracket's matches, so the dialog can tell whether play has started.
   * `bracketState` alone cannot: it never reads 'in_progress' in practice.
   * Undefined until they load, which reads the same as none.
   */
  matches: PlayoffMatch[] | undefined;
}

interface TeamItem {
  id: string;
  name: string;
  seed: number;
}

const SeedSortableList: React.FC<{ teamIds: string[]; teams: TeamItem[]; disabled: boolean }> = ({
  teamIds,
  teams,
  disabled,
}) => (
  <SortableContext items={teamIds} strategy={verticalListSortingStrategy}>
    <div className="space-y-2">
      <AnimatePresence mode="popLayout">
        {teams.map((team) => (
          <SortableTeamItem
            key={team.id}
            id={team.id}
            name={team.name}
            seed={team.seed}
            disabled={disabled}
          />
        ))}
      </AnimatePresence>
    </div>
  </SortableContext>
);

interface SeedDragSectionProps {
  sensors: ReturnType<typeof useSensors>;
  onDragStart: (event: DragStartEvent) => void;
  onDragEnd: (event: DragEndEvent) => void;
  teamIds: string[];
  teams: TeamItem[];
  disabled: boolean;
  activeTeam: TeamItem | undefined;
}

// Drag-to-reorder list of teams, with the floating item shown while dragging
const SeedDragSection: React.FC<SeedDragSectionProps> = ({
  sensors,
  onDragStart,
  onDragEnd,
  teamIds,
  teams,
  disabled,
  activeTeam,
}) => (
  <div className="py-4">
    <h3 className="text-sm font-medium mb-3">Drag to Reorder Teams:</h3>

    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <SeedSortableList teamIds={teamIds} teams={teams} disabled={disabled} />

      <DragOverlay
        dropAnimation={{
          duration: 200,
          easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)',
        }}
      >
        {activeTeam ? <DragOverlayItem name={activeTeam.name} seed={activeTeam.seed} /> : null}
      </DragOverlay>
    </DndContext>
  </div>
);

export const SeedingUpdateDialog: React.FC<SeedingUpdateDialogProps> = ({
  open,
  onOpenChange,
  bracketId,
  bracketName,
  currentParticipants,
  bracketState,
  matches,
}) => {
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateSeeding = useUpdateSeeding();

  // Sensors for drag and drop
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Require 8px movement before activating drag
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Update teams whenever currentParticipants changes
  useEffect(() => {
    // A participant row with no team_id is a BYE, not a team. Filtering on the
    // name cannot find them: brackets built before `participant.team_id`
    // existed store those rows with a null name, and BracketDetail coerces that
    // to '' on the way in. They used to be submitted as teams under the
    // participant row's own primary key, which is not a team id, and the
    // re-seed failed outright.
    const processedTeams = currentParticipants
      .filter((p): p is Participant & { team_id: string } => Boolean(p.team_id))
      .sort((a, b) => (a.position || 0) - (b.position || 0))
      .map((p, idx) => ({
        id: p.team_id,
        name: p.name,
        seed: p.position || idx + 1,
      }));

    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync state from incoming props/derived values
    setTeams(processedTeams);
  }, [currentParticipants]);

  /**
   * Re-seeding is only safe before the bracket starts. `bracketState` cannot
   * answer that on its own: nothing writes 'in_progress' to it, so a bracket
   * half way through a tournament still says 'pending'. The matches are
   * checked too, exactly as the Edit Bracket dialog checks them.
   */
  const canUpdate = bracketState === 'pending' && !hasPlayStarted(matches);
  const stateLabel = bracketState === 'completed' ? 'completed' : 'in progress';

  const activeTeam = useMemo(() => teams.find((t) => t.id === activeId), [teams, activeId]);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over || active.id === over.id) return;

    setTeams((items) => {
      const oldIndex = items.findIndex((item) => item.id === active.id);
      const newIndex = items.findIndex((item) => item.id === over.id);

      const reordered = arrayMove(items, oldIndex, newIndex);

      // Reassign seeds based on new order
      return reordered.map((team, idx) => ({
        ...team,
        seed: idx + 1,
      }));
    });
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await updateSeeding.mutateAsync({
        bracketId,
        newSeeding: teams,
        keepSameSize: true,
      });

      toast({
        title: 'Seeding updated',
        description: `Successfully updated seeding for ${bracketName}`,
      });

      queryClient.invalidateQueries({ queryKey: ['bracket', bracketId] });
      queryClient.invalidateQueries({ queryKey: ['brackets'] });
      queryClient.invalidateQueries({ queryKey: ['bracket-participants', bracketId] });

      onOpenChange(false);
    } catch (error) {
      toast({
        title: 'Update failed',
        description: error instanceof Error ? error.message : 'Failed to update seeding',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const generateFirstRoundPreview = () => {
    const sorted = [...teams].sort((a, b) => a.seed - b.seed);
    const matchups: { seed1: number; team1: string; seed2: number; team2: string }[] = [];
    const halfPoint = Math.ceil(sorted.length / 2);

    for (let i = 0; i < halfPoint; i++) {
      const team1 = sorted[i];
      const team2 = sorted[sorted.length - 1 - i];
      if (team2) {
        matchups.push({
          seed1: team1.seed,
          team1: team1.name,
          seed2: team2.seed,
          team2: team2.name,
        });
      }
    }

    return matchups;
  };

  const teamIds = useMemo(() => teams.map((t) => t.id), [teams]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* grid-cols-1 (a minmax(0,1fr) track): the shared DialogContent is a grid,
          and its auto track grows to the full width of the truncated team names,
          so the pop-up scrolled sideways on a phone. */}
      <DialogContent className="grid-cols-1 max-w-2xl max-h-[80vh] supports-[height:80dvh]:max-h-[80dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Update Bracket Seeding</DialogTitle>
          <DialogDescription>
            Drag teams to reorder seeding. Changes will update matchups if no results have been
            entered yet.
          </DialogDescription>
        </DialogHeader>

        {!canUpdate && (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" />
            <AlertDescription>
              Cannot update seeding after matches have started. This bracket is currently{' '}
              {stateLabel}.
            </AlertDescription>
          </Alert>
        )}

        <SeedDragSection
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          teamIds={teamIds}
          teams={teams}
          disabled={!canUpdate}
          activeTeam={activeTeam}
        />

        <div className="bg-muted/50 p-4 rounded-lg">
          <h3 className="text-sm font-medium mb-2">First Round Matchup Preview:</h3>
          <div className="space-y-1 text-sm">
            {generateFirstRoundPreview().map((matchup) => (
              <div
                key={`${matchup.seed1}-vs-${matchup.seed2}`}
                className="flex justify-between items-center py-1"
              >
                <span className="flex-1">
                  #{matchup.seed1} {matchup.team1}
                </span>
                <span className="text-muted-foreground px-2">vs</span>
                <span className="flex-1 text-right">
                  #{matchup.seed2} {matchup.team2}
                </span>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!canUpdate || isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 size-4 animate-spin" />}
            Update Seeding
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
