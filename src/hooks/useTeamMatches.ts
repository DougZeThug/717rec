import { useQuery } from '@tanstack/react-query';

import { fetchTeamMatchesData } from '@/services/matches/MatchReadService';
import { Match } from '@/types';
import { liveRefetchInterval } from '@/utils/leagueNight';
import { isMatchCompleted } from '@/utils/matchStatus';

export const useTeamMatches = (teamId: string | undefined) => {
  const matchesQuery = useQuery({
    queryKey: ['team-matches', teamId],
    queryFn: async () => {
      if (!teamId) return { upcomingMatches: [], pastMatches: [], noActiveSeason: false };

      const data = await fetchTeamMatchesData(teamId);

      // Null is the service's "no active season" (off-season), not a failure.
      if (!data) {
        return { upcomingMatches: [], pastMatches: [], noActiveSeason: true };
      }

      const matchData = data;

      // Map database rows to Match interface with camelCase properties
      const mappedMatches = matchData.map((row) => ({
        id: row.id,
        team1Id: row.team1_id,
        team2Id: row.team2_id,
        team1Score: row.team1_score,
        team2Score: row.team2_score,
        date: row.date,
        location: row.location,
        iscompleted: row.iscompleted,
        winnerId: row.winner_id,
        loserId: row.loser_id,
        round_number: row.round_number,
        position: row.position,
        bracket_id: row.bracket_id,
        match_type: row.match_type,
        next_match_id: row.next_match_id,
        next_loser_match_id: row.next_loser_match_id,
        best_of: row.best_of,
        created_at: row.created_at,
        team1_game_wins: row.team1_game_wins,
        team2_game_wins: row.team2_game_wins,
        team1Details: row.team1 ? (Array.isArray(row.team1) ? row.team1[0] : row.team1) : null,
        team2Details: row.team2 ? (Array.isArray(row.team2) ? row.team2[0] : row.team2) : null,
      })) as Match[];

      return {
        upcomingMatches: mappedMatches.filter((m) => !isMatchCompleted(m)),
        pastMatches: mappedMatches.filter(isMatchCompleted),
        noActiveSeason: false,
      };
    },
    enabled: Boolean(teamId),
    staleTime: 0, // Always fresh - instant updates
    refetchOnWindowFocus: true,
    // Every minute on league night, like the Schedule: an admin confirms a score
    // on another device, and an open Home or team page must follow. Wrapped:
    // TanStack passes the query as the first argument.
    refetchInterval: () => liveRefetchInterval(),
  });

  return {
    upcomingMatches: matchesQuery.data?.upcomingMatches ?? [],
    pastMatches: matchesQuery.data?.pastMatches ?? [],
    isLoadingMatches: matchesQuery.isLoading,
    /** The read worked and there is no active season: the off-season. */
    isOffSeason: matchesQuery.data?.noActiveSeason === true,
    matchesError: matchesQuery.error,
    /**
     * The read failed with no matches to show. A failed refresh keeps the
     * matches it had, so it is not counted here (`matchesError` still is).
     */
    isMatchesError: matchesQuery.isLoadingError,
    refetchMatches: matchesQuery.refetch,
  };
};
