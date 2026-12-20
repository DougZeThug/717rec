import { useQuery } from '@tanstack/react-query';

import { fetchTeamSeasonResults } from '@/services/teamSeasonStats/fetchTeamSeasonResults';

/**
 * A team's stored result per season, newest first (the team page's last-season
 * cards). One small read per team; idle without an id or when not enabled.
 */
export const useTeamSeasonResults = (teamId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: ['team-season-results', teamId],
    queryFn: () => fetchTeamSeasonResults(teamId as string),
    enabled: enabled && Boolean(teamId),
  });
