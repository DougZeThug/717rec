import { useQuery } from '@tanstack/react-query';

import { fetchAllTeamsCareerPowerScores } from '@/services/rankings/RankingCareerService';

export interface TeamCareerData {
  teamId: string;
  teamName: string;
  divisionName: string | null;
  seasonData: Array<{
    seasonId: string;
    seasonName: string;
    /** Null when the season has no score, or when a later correction made it old. */
    powerScore: number | null;
    isInReview?: boolean;
    seasonOrder: number;
  }>;
}

/**
 * Every team's Power Score by season, for the Standings career chart.
 *
 * `enabled: false` holds the read back. The chart card starts closed, and the
 * read used to run anyway: three reads (seasons, team_season_stats, teams) that
 * competed with the Standings rows on a slow phone. Now it runs when the card
 * is opened.
 */
export const useAllTeamsCareerPowerScores = (options?: { enabled?: boolean }) => {
  return useQuery<TeamCareerData[]>({
    queryKey: ['all-teams-career-power-scores'],
    queryFn: fetchAllTeamsCareerPowerScores,
    staleTime: 60000,
    enabled: options?.enabled ?? true,
  });
};
