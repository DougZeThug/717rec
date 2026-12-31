import React, { useMemo } from 'react';

import { TeamsDivisionSection } from '@/components/teams/TeamsDivisionSection';
import { useEntryState } from '@/hooks/useEntryState';
import { Team } from '@/types';

import { SectionDivisionContext } from './shared/sectionDivision';

interface TeamsByDivisionProps {
  /** Each division's teams, already in the page's sort order (TeamsContainer). */
  teamsByDivision: Record<string, Team[]>;
  getDivisionName: (displayDivision: string | undefined) => string;
  onEditTeam: (team: Team) => void;
  onDeleteTeam: (teamId: string) => void;
  isLoading: boolean;
  viewMode: 'grid' | 'list';
}

export const TeamsByDivision: React.FC<TeamsByDivisionProps> = ({
  teamsByDivision,
  getDivisionName,
  onEditTeam,
  onDeleteTeam,
  isLoading,
  viewMode,
}) => {
  // Null until the first division is opened, '' when a visitor closed the open one.
  // Kept for the history entry: Back from a team finds the same division open.
  const [open, setOpen] = useEntryState<string | null>('open-division', null);
  // Only a division the visitor opened scrolls itself into view: one that opens by
  // default, or that was open before Back, must leave the page alone.
  const [isByVisitor, setIsByVisitor] = React.useState(false);

  // Filter out empty divisions
  const nonEmptyDivisions = useMemo(
    () =>
      Object.keys(teamsByDivision).filter(
        (displayDivision) => teamsByDivision[displayDivision].length > 0
      ),
    [teamsByDivision]
  );

  // Open the first division once the teams arrive. This used to be a lazy
  // useState initialiser, which ran on first mount while teamsByDivision was
  // still {} — so it settled on null and no division ever opened, leaving a
  // phone visitor looking at three collapsed headings and no teams.
  React.useEffect(() => {
    if (open === null && nonEmptyDivisions.length > 0) setOpen(nonEmptyDivisions[0]);
  }, [open, setOpen, nonEmptyDivisions]);

  const toggleDivision = (displayDivision: string) => {
    setIsByVisitor(true);
    setOpen(open === displayDivision ? '' : displayDivision);
  };

  if (nonEmptyDivisions.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">No teams available in any division.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-6">
      {nonEmptyDivisions.map((displayDivision) => {
        const divisionTeams = teamsByDivision[displayDivision];
        const divisionName = getDivisionName(displayDivision);
        const isExpanded = open === displayDivision;

        return (
          <SectionDivisionContext.Provider key={displayDivision} value={displayDivision}>
            <TeamsDivisionSection
              divisionName={divisionName}
              teams={divisionTeams}
              isExpanded={isExpanded}
              scrollIntoViewOnExpand={isExpanded && isByVisitor}
              onToggleExpand={() => toggleDivision(displayDivision)}
              onEditTeam={onEditTeam}
              onDeleteTeam={onDeleteTeam}
              isLoading={isLoading}
              viewMode={viewMode}
            />
          </SectionDivisionContext.Provider>
        );
      })}
    </div>
  );
};
