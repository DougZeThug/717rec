import { useTeamsArray } from './teams';
import { useTeamMutations } from './useTeamMutations';

export function useTeams() {
  const { teams, isLoading, error, failedToLoad, fetchTeams } = useTeamsArray();
  const { createTeam, updateTeam, deleteTeam } = useTeamMutations();

  return {
    teams,
    isLoading,
    error,
    failedToLoad,
    fetchTeams,
    createTeam,
    updateTeam,
    deleteTeam,
  };
}
