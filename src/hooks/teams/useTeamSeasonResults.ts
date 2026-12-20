import { useQuery } from '@tanstack/react-query';

import {
  fetchAllTeamSeasonResults,
  fetchTeamSeasonResults,
} from '@/services/teamSeasonStats/fetchTeamSeasonResults';
import { lastSeasonByTeam } from '@/utils/teamDetailsUtils/lastSeason';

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

/**
 * Each team's last season, by team id (the Teams page cards), picked as the
 * team page picks it. One read for the whole league; enable it only when a
 * listed team has no result this season. A team with no entry has none.
 */
export const useLastSeasonByTeam = (enabled: boolean) =>
  useQuery({
    queryKey: ['team-season-results', 'all'],
    queryFn: () => fetchAllTeamSeasonResults(),
    select: lastSeasonByTeam,
    enabled,
  });
