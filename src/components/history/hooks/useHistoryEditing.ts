import { useCallback, useMemo, useState } from 'react';

import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { getHistoryDivisionOrder } from '@/utils/historyDivisionUtils';

import { compareByPlace, placesAfterDrop, placesAfterLeave } from '../historyPlaces';

export interface EditableTeam {
  team_id: string;
  season_id: string;
  team_name: string;
  team_logo_url: string | null;
  team_image_url: string | null;
  division_name: string;
  playoff_rank: number | null;
  match_wins: number;
  match_losses: number;
  game_wins: number;
  game_losses: number;
  sos: number | null;
  power_score: number | null;
  champion: boolean;
  runner_up: boolean;
}

interface UseHistoryEditingProps {
  initialTeams: EditableTeam[];
  seasonId: string;
}

interface UseHistoryEditingReturn {
  teams: EditableTeam[];
  divisions: string[];
  moveTeam: (teamId: string, toDivision: string, newIndex: number) => void;
  reorderTeamInDivision: (divisionName: string, oldIndex: number, newIndex: number) => void;
  addDivision: (name: string) => void;
  renameDivision: (oldName: string, newName: string) => void;
  removeDivision: (name: string) => boolean;
  getTeamsByDivision: (divisionName: string) => EditableTeam[];
  hasChanges: boolean;
  getChanges: () => EditableTeam[];
  resetChanges: () => void;
  /** True after a save that failed for some teams: the stored order can be half new, half old. */
  hasFailedSaves: boolean;
  /** Call before a save: remembers the stored values of its teams, for Reset if it fails. */
  startSave: () => void;
  /** Call after a save, with every team in it when any of them failed, else with none. */
  finishSave: (unsettledTeamIds: readonly string[]) => void;
}

// Case-insensitive division name comparison
const divisionsMatch = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// Map a stored division_name to the value used in the editor.
// archive_season() now writes literal "Intermediate 1" / "Intermediate 2" directly,
// so this is just a null guard.
const toEditableDivision = (divisionName: string | null): string => divisionName ?? 'Uncategorized';

/** The teams whose division or place is not the stored one. */
const getEditedTeams = (teams: EditableTeam[], originalTeams: EditableTeam[]) =>
  teams.filter((team) => {
    const original = originalTeams.find((t) => t.team_id === team.team_id);
    if (!original) return true;
    return (
      team.division_name !== original.division_name || team.playoff_rank !== original.playoff_rank
    );
  });

export const useHistoryEditing = ({
  initialTeams,
  seasonId: _seasonId,
}: UseHistoryEditingProps): UseHistoryEditingReturn => {
  // Local state for teams being edited
  const [teams, setTeams] = useState<EditableTeam[]>(() =>
    initialTeams.map((t) => ({
      ...t,
      division_name: toEditableDivision(t.division_name),
    }))
  );

  // Track original state to detect changes
  const [originalTeams, setOriginalTeams] = useState<EditableTeam[]>(() =>
    initialTeams.map((t) => ({
      ...t,
      division_name: toEditableDivision(t.division_name),
    }))
  );

  // Track custom divisions (ones that don't have any teams yet)
  const [customDivisions, setCustomDivisions] = useState<string[]>([]);

  // A swap is one write per team, so a save can store one half of it. Until a
  // save works for every team, each team of the failed one is written again,
  // also the ones that worked: what the database holds for them is not certain
  // (an answer can get lost, and the read after the save can fail too).
  const [unsettledIds, setUnsettledIds] = useState<ReadonlySet<string>>(new Set());
  // The stored values of each team in a failed save, from before its first try.
  // The data read after that save can hold two teams in one place, so Reset goes
  // back to these. Only the teams in the save: the fresh data is right for the rest.
  const [valuesBeforeSave, setValuesBeforeSave] = useState<ReadonlyMap<string, EditableTeam>>(
    new Map()
  );

  // Sync editing state when the source data changes (e.g., after a save/refetch).
  // Edits that the fresh data does not hold stay: a save can fail for some teams,
  // and a refresh can land while the admin works. Then they are still unsaved.
  // Done during render via a previous-value comparison rather than in an effect,
  // so the refreshed data shows on the first render instead of flashing the stale
  // edit state for one frame. initialTeams is memoized by the caller, so its
  // reference only changes when the underlying data actually changes.
  const [prevInitialTeams, setPrevInitialTeams] = useState(initialTeams);
  if (initialTeams !== prevInitialTeams) {
    setPrevInitialTeams(initialTeams);
    const newTeams = initialTeams.map((t) => ({
      ...t,
      division_name: toEditableDivision(t.division_name),
    }));
    setOriginalTeams(newTeams);
    const edits = new Map(getEditedTeams(teams, originalTeams).map((t) => [t.team_id, t]));
    setTeams(
      newTeams.map((t) => {
        const { division_name, playoff_rank } = edits.get(t.team_id) ?? t;
        return { ...t, division_name, playoff_rank };
      })
    );
    setCustomDivisions((prev) =>
      prev.filter((d) => !newTeams.some((t) => divisionsMatch(t.division_name, d)))
    );
  }

  // Get all unique division names
  const divisions = useMemo(() => {
    const teamDivisions = new Set(teams.map((t) => t.division_name));
    customDivisions.forEach((d) => teamDivisions.add(d));
    // Sort by proper division order: Competitive → Intermediate → Recreational
    return Array.from(teamDivisions).sort((a, b) => {
      return getHistoryDivisionOrder(a) - getHistoryDivisionOrder(b);
    });
  }, [teams, customDivisions]);

  // Get teams for a specific division, sorted by playoff_rank
  const getTeamsByDivision = useCallback(
    (divisionName: string): EditableTeam[] => {
      return teams
        .filter((t) => divisionsMatch(t.division_name, divisionName))
        .sort(compareByPlace);
    },
    [teams]
  );

  // Move a team to a different division at a specific position
  const moveTeam = useCallback((teamId: string, toDivision: string, newIndex: number) => {
    setTeams((prev) => {
      const movedTeam = prev.find((t) => t.team_id === teamId);
      if (!movedTeam) return prev;

      const fromDivision = movedTeam.division_name;
      const others = prev.filter((t) => t.team_id !== teamId).sort(compareByPlace);
      const newPlaces = new Map<string, number>();

      // A team with no place gets none, so its move changes no place at all.
      // Places inside a Hidden division stay as they are stored.
      if (movedTeam.playoff_rank !== null) {
        if (!isHiddenDivisionName(toDivision)) {
          const target = others.filter((t) => divisionsMatch(t.division_name, toDivision));
          placesAfterDrop(target, teamId, newIndex).forEach((place, id) =>
            newPlaces.set(id, place)
          );
        }
        if (!divisionsMatch(fromDivision, toDivision) && !isHiddenDivisionName(fromDivision)) {
          const source = others.filter((t) => divisionsMatch(t.division_name, fromDivision));
          placesAfterLeave(source).forEach((place, id) => newPlaces.set(id, place));
        }
      }

      return prev.map((t) => ({
        ...t,
        division_name: t.team_id === teamId ? toDivision : t.division_name,
        playoff_rank: newPlaces.get(t.team_id) ?? t.playoff_rank,
      }));
    });
  }, []);

  // Reorder teams within the same division
  const reorderTeamInDivision = useCallback(
    (divisionName: string, oldIndex: number, newIndex: number) => {
      if (isHiddenDivisionName(divisionName)) return;

      setTeams((prev) => {
        const divisionTeams = prev
          .filter((t) => divisionsMatch(t.division_name, divisionName))
          .sort(compareByPlace);
        const movedTeam = divisionTeams.at(oldIndex);
        const overTeam = divisionTeams.at(newIndex);

        // A team with no place gets none. A drop on a team with the same place changes nothing.
        if (!movedTeam || !overTeam || movedTeam.playoff_rank === null) return prev;
        if (movedTeam.playoff_rank === overTeam.playoff_rank) return prev;

        const others = divisionTeams.filter((t) => t.team_id !== movedTeam.team_id);
        const newPlaces = placesAfterDrop(others, movedTeam.team_id, newIndex);
        return prev.map((t) => ({
          ...t,
          playoff_rank: newPlaces.get(t.team_id) ?? t.playoff_rank,
        }));
      });
    },
    []
  );

  // Add a new empty division
  const addDivision = useCallback((name: string) => {
    setCustomDivisions((prev) => {
      if (prev.some((d) => d.toLowerCase() === name.toLowerCase())) return prev;
      return [...prev, name];
    });
  }, []);

  // Rename a division (updates all teams in that division)
  const renameDivision = useCallback((oldName: string, newName: string) => {
    if (divisionsMatch(oldName, newName)) return;

    setTeams((prev) =>
      prev.map((t) => {
        if (divisionsMatch(t.division_name, oldName)) {
          return { ...t, division_name: newName };
        }
        return t;
      })
    );

    // Also update custom divisions if applicable
    setCustomDivisions((prev) =>
      prev
        .map((d) => (divisionsMatch(d, oldName) ? newName : d))
        .filter((d, i, arr) => arr.indexOf(d) === i)
    );
  }, []);

  // Remove an empty division
  const removeDivision = useCallback(
    (name: string): boolean => {
      const teamsInDivision = teams.filter((t) => divisionsMatch(t.division_name, name));
      if (teamsInDivision.length > 0) {
        return false; // Can't remove division with teams
      }

      setCustomDivisions((prev) => prev.filter((d) => !divisionsMatch(d, name)));
      return true;
    },
    [teams]
  );

  // All teams to save: changed ones, and ones from a save that failed. The editor's
  // division_name and playoff_rank are stored verbatim — no Intermediate 1/2
  // rewriting or rank offsets.
  const changes = useMemo(() => {
    const edited = new Set(getEditedTeams(teams, originalTeams));
    return teams.filter((team) => edited.has(team) || unsettledIds.has(team.team_id));
  }, [teams, originalTeams, unsettledIds]);
  const getChanges = useCallback((): EditableTeam[] => changes, [changes]);

  const startSave = () => {
    const saved = new Set(changes.map((t) => t.team_id));
    const stored = originalTeams.filter((t) => saved.has(t.team_id));
    // A second try keeps the values from before the first one.
    setValuesBeforeSave(
      (before) => new Map([...stored.map((t) => [t.team_id, t] as const), ...before])
    );
  };
  const finishSave = (teamIds: readonly string[]) => {
    setUnsettledIds(new Set(teamIds));
    if (teamIds.length === 0) setValuesBeforeSave(new Map());
  };

  // Check if there are any changes
  const hasChanges =
    teams.length !== originalTeams.length || changes.length > 0 || customDivisions.length > 0;

  // Reset all changes: back to the stored values, or for the teams of a save that
  // failed halfway to the ones before it. A save then writes those back.
  const resetChanges = useCallback(() => {
    setTeams(
      originalTeams.map((t) => {
        const { division_name, playoff_rank } = valuesBeforeSave.get(t.team_id) ?? t;
        return { ...t, division_name: division_name || 'Uncategorized', playoff_rank };
      })
    );
    setCustomDivisions([]);
  }, [originalTeams, valuesBeforeSave]);

  return {
    teams,
    divisions,
    moveTeam,
    reorderTeamInDivision,
    addDivision,
    renameDivision,
    removeDivision,
    getTeamsByDivision,
    hasChanges,
    getChanges,
    resetChanges,
    hasFailedSaves: unsettledIds.size > 0,
    startSave,
    finishSave,
  };
};
