import { Edit3, Eye, RotateCcw } from 'lucide-react';
import React, { useState } from 'react';

import ManualTeamAssignment from '@/components/admin/auto-schedule/ManualTeamAssignment';
import InteractiveSchedulePreview from '@/components/admin/batch-matches/auto-schedule/InteractiveSchedulePreview';
import SchedulePreview from '@/components/admin/batch-matches/auto-schedule/SchedulePreview';
import { WarningDisplay } from '@/components/admin/batch-matches/auto-schedule/WarningDisplay';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TimeBlockTeamsMap } from '@/types/autoSchedule';
import { validateTeamCounts } from '@/utils/autoSchedule/edgeCaseUtils';

interface TeamsTabProps {
  timeBlockTeams: TimeBlockTeamsMap;
  selectedDate: Date | null;
  unmatchedTeamIds: string[];
  oddBlocks: number;
  totalTeams: number;
  onManualTeamAssign?: (updatedTeams: TimeBlockTeamsMap) => void;
  originalTimeBlockTeams?: TimeBlockTeamsMap; // Store original loaded teams
  /** True when Dual Match Mode is on, so the odd-block alert does not tell the admin to turn it on. */
  dualMatchMode?: boolean;
}

const TeamsHeading: React.FC = () => (
  <div>
    <h3 className="text-lg font-medium">Teams by Time Block</h3>
    <p className="text-sm text-muted-foreground">
      Review teams assigned to each time block before generating the schedule.
    </p>
  </div>
);

interface TeamsHeaderRowProps {
  showActions: boolean;
  hasModifications: boolean;
  isEditMode: boolean;
  onReset: () => void;
  onToggleEditMode: () => void;
}

/** Heading plus the Reset and Edit Teams buttons. */
const TeamsHeaderRow: React.FC<TeamsHeaderRowProps> = ({
  showActions,
  hasModifications,
  isEditMode,
  onReset,
  onToggleEditMode,
}) => (
  <div className="flex items-center justify-between">
    <TeamsHeading />

    {showActions && (
      <div className="flex items-center gap-2">
        {hasModifications && (
          <Button variant="outline" size="sm" onClick={onReset} className="flex items-center gap-2">
            <RotateCcw className="size-4" />
            Reset to Auto-Loaded
          </Button>
        )}

        <Button
          variant={isEditMode ? 'default' : 'outline'}
          size="sm"
          onClick={onToggleEditMode}
          className="flex items-center gap-2"
        >
          {isEditMode ? (
            <>
              <Eye className="size-4" />
              View Mode
            </>
          ) : (
            <>
              <Edit3 className="size-4" />
              Edit Teams
            </>
          )}
        </Button>
      </div>
    )}
  </div>
);

const EMPTY_TIME_BLOCK_TEAMS: TimeBlockTeamsMap = {};

const TeamsTab: React.FC<TeamsTabProps> = ({
  timeBlockTeams,
  selectedDate,
  unmatchedTeamIds,
  oddBlocks,
  totalTeams,
  onManualTeamAssign,
  originalTimeBlockTeams = EMPTY_TIME_BLOCK_TEAMS,
  dualMatchMode,
}) => {
  const [activeTab, setActiveTab] = useState<string>('auto');
  const [isEditMode, setIsEditMode] = useState(false);

  // Check for blocks with insufficient teams
  const { insufficientBlocks } = validateTeamCounts(timeBlockTeams);

  // Handle manual team assignment
  const handleTeamsAssigned = (manualTeams: TimeBlockTeamsMap) => {
    if (onManualTeamAssign) {
      // Merge manual teams with existing teams
      const updatedTeamBlocks = { ...timeBlockTeams };

      // Add manually assigned teams to the respective time blocks
      Object.entries(manualTeams).forEach(([blockKey, teams]) => {
        if (updatedTeamBlocks[blockKey]) {
          // If the block already exists, add the new teams (avoid duplicates)
          const existingTeamIds = updatedTeamBlocks[blockKey].map((team) => team.id);
          const newTeams = teams.filter((team) => !existingTeamIds.includes(team.id));
          updatedTeamBlocks[blockKey] = [...updatedTeamBlocks[blockKey], ...newTeams];
        } else {
          // If the block doesn't exist yet, create it with the selected teams
          updatedTeamBlocks[blockKey] = teams;
        }
      });

      onManualTeamAssign(updatedTeamBlocks);

      // Switch to auto tab to see the updated team list
      setActiveTab('auto');
    }
  };

  // Handle interactive team updates
  const handleTeamUpdate = (updatedTeams: TimeBlockTeamsMap) => {
    onManualTeamAssign?.(updatedTeams);
  };

  // Reset to original auto-loaded teams
  const handleResetToOriginal = () => {
    onManualTeamAssign?.(originalTimeBlockTeams);
    setIsEditMode(false);
  };

  // Check if teams have been modified from original
  const hasModifications =
    JSON.stringify(timeBlockTeams) !== JSON.stringify(originalTimeBlockTeams);

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid grid-cols-2">
          {/* On a phone the two labels run into each other (paper tabs are wide
              mono caps): let them wrap there only. */}
          <TabsTrigger value="auto" className="max-[430px]:whitespace-normal">
            Auto-Loaded Teams
          </TabsTrigger>
          <TabsTrigger value="manual" className="max-[430px]:whitespace-normal">
            Manual Assignment
          </TabsTrigger>
        </TabsList>

        <TabsContent value="auto" className="space-y-4 mt-4">
          <TeamsHeaderRow
            showActions={totalTeams > 0}
            hasModifications={hasModifications}
            isEditMode={isEditMode}
            onReset={handleResetToOriginal}
            onToggleEditMode={() => setIsEditMode(!isEditMode)}
          />

          {totalTeams > 0 ? (
            isEditMode ? (
              <InteractiveSchedulePreview
                timeBlockTeams={timeBlockTeams}
                date={selectedDate}
                unmatchedTeamIds={unmatchedTeamIds}
                isEditMode
                onTeamUpdate={handleTeamUpdate}
              />
            ) : (
              <SchedulePreview
                timeBlockTeams={timeBlockTeams}
                date={selectedDate}
                unmatchedTeamIds={unmatchedTeamIds}
              />
            )
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <p>Select a date and load teams to preview schedule</p>
              <p className="text-sm mt-2">
                Or use the &quot;Manual Assignment&quot; tab to add teams manually
              </p>
            </div>
          )}

          {(oddBlocks > 0 || insufficientBlocks.length > 0) && (
            <WarningDisplay
              oddBlocks={oddBlocks}
              unmatchedTeams={unmatchedTeamIds?.length || 0}
              insufficientBlocks={insufficientBlocks}
              dualMatchMode={dualMatchMode}
            />
          )}
        </TabsContent>

        <TabsContent value="manual" className="mt-4">
          <ManualTeamAssignment selectedDate={selectedDate} onTeamsAssigned={handleTeamsAssigned} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default TeamsTab;
