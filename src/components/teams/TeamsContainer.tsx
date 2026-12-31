import React, { useCallback, useMemo } from 'react';

import { searchTeams } from '@/components/navigation/searchTeams';
import { DeferredForm } from '@/components/shared/DeferredForm';
import { createFormLoader } from '@/components/shared/formLoader';
import { TeamDeleteDialog } from '@/components/teams/TeamDeleteDialog';
import { TeamList } from '@/components/teams/TeamList';
import { TeamsByDivision } from '@/components/teams/TeamsByDivision';
import { Button } from '@/components/ui/button';
import { ErrorDisplay } from '@/components/ui/error-display';
import { useDivisions } from '@/hooks/useDivisions';
import { useTeamManagement } from '@/hooks/useTeamManagement';
import { DisplayMode, SortMode } from '@/hooks/useTeamsPreferences';
import { Team } from '@/types';
import { groupTeamsByDisplayDivision } from '@/utils/teamGrouping';

// Only an admin edits a team. The form and its image upload load on first use.
const teamEditForm = createFormLoader(() =>
  import('@/components/teams/TeamEditForm').then((m) => m.TeamEditForm)
);

interface TeamsContainerProps {
  displayMode: DisplayMode;
  viewMode: 'grid' | 'list';
  sortMode: SortMode;
  /** What the reader looks for. No text: the whole directory. */
  search?: { text: string; onClear: () => void };
}

const resultOf = (count: number, text: string): string => {
  if (count === 0) return `No team matches “${text}”.`;
  return count === 1 ? '1 team found' : `${count} teams found`;
};

// Updated to work with display divisions
const getDivisionName = (displayDivision: string | undefined): string => {
  if (!displayDivision) return 'Unassigned Division';
  return `${displayDivision} Division`;
};

const TeamsContainer: React.FC<TeamsContainerProps> = ({
  displayMode,
  viewMode,
  sortMode,
  search,
}) => {
  const {
    teams,
    isLoading,
    error,
    refetch,
    teamToEdit,
    setTeamToEdit,
    deleteTeamId,
    setDeleteTeamId,
    isDeleting,
    handleUpdateTeam,
    handleDeleteTeam,
  } = useTeamManagement();

  const { divisions } = useDivisions();

  const uniqueTeams = useMemo(() => {
    const uniqueTeamMap = new Map<string, Team>();
    teams.forEach((team) => {
      if (!uniqueTeamMap.has(team.id)) {
        uniqueTeamMap.set(team.id, team);
      }
    });
    return Array.from(uniqueTeamMap.values());
  }, [teams]);

  // Group teams by display division instead of actual division_id
  const teamsByDisplayDivision = useMemo(() => {
    return groupTeamsByDisplayDivision(uniqueTeams, divisions);
  }, [uniqueTeams, divisions]);

  // The one place the Teams page sorts. The page passes A-Z when no team has a
  // result this season (no Power Score to sort by).
  const sortTeams = useCallback(
    (arr: Team[]) => {
      if (sortMode === 'alpha') {
        return [...arr].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      }
      return [...arr].sort((a, b) => (b.power_score ?? 0) - (a.power_score ?? 0));
    },
    [sortMode]
  );

  const sortedTeamsByDivision = useMemo(() => {
    const sorted: Record<string, Team[]> = {};
    for (const displayDivision of Object.keys(teamsByDisplayDivision)) {
      sorted[displayDivision] = sortTeams(teamsByDisplayDivision[displayDivision]);
    }
    return sorted;
  }, [teamsByDisplayDivision, sortTeams]);

  const sortedAllTeams = useMemo(() => sortTeams(uniqueTeams), [uniqueTeams, sortTeams]);

  const searchText = search?.text;
  /** Best match first, whatever the sort. Undefined with no text. */
  const found = useMemo(
    () => (searchText ? searchTeams(uniqueTeams, searchText).found : undefined),
    [uniqueTeams, searchText]
  );
  const hasNoMatch = found?.length === 0 && uniqueTeams.length > 0;
  const hasFailed = !isLoading && Boolean(error);
  const loadError = (
    <ErrorDisplay
      variant="card"
      error="We couldn't load the teams. Please try again."
      onRetry={refetch}
    />
  );

  return (
    <div>
      <p
        role="status"
        className="text-sm text-muted-foreground not-empty:pb-3 [overflow-wrap:anywhere]"
      >
        {found && searchText && uniqueTeams.length > 0 && resultOf(found.length, searchText)}
      </p>
      {hasNoMatch && (
        <Button variant="outline" className="min-h-11" onClick={search?.onClear}>
          Clear search
        </Button>
      )}
      {/* The teams of an older read: the one the reader looks for can be new. */}
      {hasNoMatch && hasFailed && <div className="pt-3">{loadError}</div>}
      {teamToEdit && (
        <div key={teamToEdit.id}>
          <DeferredForm
            loader={teamEditForm}
            name="team form"
            onDismiss={() => setTeamToEdit(null)}
          >
            {(TeamEditForm) => (
              <TeamEditForm
                team={teamToEdit}
                onSubmit={handleUpdateTeam}
                onCancel={() => setTeamToEdit(null)}
              />
            )}
          </DeferredForm>
        </div>
      )}
      {/* Keyed so a new view or sort starts the lists fresh, as before. */}
      <div key={`${displayMode}-${sortMode}`}>
        {displayMode === 'grouped' && (
          // Only out of sight during a search: the open division is there again after it.
          <div hidden={Boolean(found)}>
            {hasFailed ? (
              loadError
            ) : (
              <TeamsByDivision
                teamsByDivision={sortedTeamsByDivision}
                getDivisionName={getDivisionName}
                onEditTeam={setTeamToEdit}
                onDeleteTeam={setDeleteTeamId}
                isLoading={isLoading}
                viewMode={viewMode}
              />
            )}
          </div>
        )}
        {(found ? !hasNoMatch : displayMode === 'all') && (
          <TeamList
            teams={found ?? sortedAllTeams}
            isLoading={isLoading}
            error={error}
            onRetry={refetch}
            onEdit={setTeamToEdit}
            onDelete={setDeleteTeamId}
            viewMode={viewMode}
          />
        )}
      </div>
      <TeamDeleteDialog
        isOpen={Boolean(deleteTeamId)}
        onClose={() => setDeleteTeamId(null)}
        onConfirm={handleDeleteTeam}
        isDeleting={isDeleting}
      />
    </div>
  );
};

export default TeamsContainer;
