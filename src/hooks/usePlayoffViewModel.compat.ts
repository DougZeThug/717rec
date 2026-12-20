import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useTeamsArray } from '@/hooks/teams';
import { useDivisions } from '@/hooks/useDivisions';
import type { BracketsOverviewRow } from '@/services/brackets/BracketReadService';
import { fetchBracketsOverview } from '@/services/brackets/BracketReadService';
import type { PlayoffBracket } from '@/types/playoffTypes';
import { bracketLog } from '@/utils/logger';
import { groupTeamsByDivision } from '@/utils/teamGrouping';

/** Playoff page data: brackets, teams, divisions. Used by usePlayoffPageData. */
export const usePlayoffData = (isAdmin = false, seasonId?: string | null) => {
  // Fetch divisions data using the proper hook
  const { divisions, isLoading: divisionsLoading } = useDivisions();

  // Fetch teams data to populate teamsByDivision
  const { teams, isLoading: teamsLoading } = useTeamsArray();

  // Fetch brackets data from Supabase with matches included
  const {
    data: brackets = [],
    isLoading: bracketsLoading,
    error: bracketsError,
    refetch: refetchBrackets,
  } = useQuery({
    queryKey: ['playoffs-brackets-overview', { isAdmin, seasonId }],
    queryFn: async () => {
      bracketLog('Fetching brackets overview for season:', seasonId);

      const data: BracketsOverviewRow[] = await fetchBracketsOverview(seasonId);

      // Transform to domain objects
      const brackets: PlayoffBracket[] = (data ?? []).map((br) => ({
        id: br.id,
        name: br.title,
        division: br.divisions?.name ?? undefined,
        divisionId: br.division_id ?? undefined,
        format: br.format ?? 'Double Elimination',
        matches: [],
        champion: undefined,
        state:
          br.state === 'underway'
            ? 'in_progress'
            : br.state === 'completed'
              ? 'completed'
              : 'pending',
        created_at: br.created_at ?? undefined,
        challonge_tournament_id: br.challonge_tournament_id ?? undefined,
        uses_brackets_manager: br.uses_brackets_manager ?? false,
        seasonId: br.season_id ?? undefined,
        wbChampion:
          br.wb_champion_id && br.wb_champion
            ? {
                id: br.wb_champion_id,
                name: br.wb_champion.name,
                logoUrl: br.wb_champion.logo_url || br.wb_champion.image_url || null,
              }
            : undefined,
      }));

      return brackets;
    },
    // Every bracket for the selected season is shown, completed ones included.
    // Hiding completed brackets made a finished bracket vanish from the page
    // the moment its last match was scored — the division card fell back to
    // "No brackets yet for this division" while the season was still open.
    // Season scoping already happens server-side in fetchBracketsOverview.
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });

  // Group brackets by display_division (consolidates to 3 main divisions)
  const bracketsByDivision = useMemo(() => {
    const grouped: Record<string, PlayoffBracket[]> = {};

    if (divisions && brackets) {
      // Initialize with empty arrays for unique display divisions (excluding Hidden)
      const uniqueDisplayDivisions = new Set<string>();
      divisions.forEach((div) => {
        if (div.display_division && div.display_division !== 'Hidden') {
          uniqueDisplayDivisions.add(div.display_division);
        }
      });

      uniqueDisplayDivisions.forEach((displayDiv) => {
        grouped[displayDiv] = [];
      });

      // Create a map of division name -> display_division for lookup
      const divisionNameToDisplay = new Map<string, string>();
      divisions.forEach((div) => {
        divisionNameToDisplay.set(div.name, div.display_division || div.name);
      });

      // Group brackets by display_division
      brackets.forEach((bracket) => {
        const divisionName = bracket.division;
        const displayDivision = divisionName ? divisionNameToDisplay.get(divisionName) : null;

        // Skip Hidden division brackets
        if (displayDivision && displayDivision !== 'Hidden' && grouped[displayDivision]) {
          grouped[displayDivision].push(bracket);
        }
      });
    }

    return grouped;
  }, [divisions, brackets]);

  /** Refetch the bracket list so a newly created bracket appears immediately. */
  const handleBracketCreated = async () => {
    await refetchBrackets();
  };

  return useMemo(
    () => ({
      brackets,
      bracketsLoading,
      divisions: divisions || [],
      divisionsLoading,
      teamsByDivision: groupTeamsByDivision(teams || []),
      bracketsByDivision,
      handleBracketCreated,
      handleTeamDivisionChange: () => Promise.resolve(), // Placeholder
      refetchBrackets,
      teams: teams || [],
      teamsLoading,
      error: bracketsError,
      isLoading: bracketsLoading || divisionsLoading || teamsLoading,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleBracketCreated exposed via memo intentionally
    [
      divisions,
      divisionsLoading,
      teams,
      teamsLoading,
      brackets,
      bracketsLoading,
      bracketsByDivision,
      refetchBrackets,
      bracketsError,
    ]
  );
};
