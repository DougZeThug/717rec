import { fetchTeamsWithOptions, type TeamsQueryOptions } from '@/services/teams/TeamFetchService';

// Unified query key for teams
export const TEAMS_QUERY_KEY = 'teams' as const;

/** The full team list, Hidden teams included. */
export const FULL_TEAM_LIST: TeamsQueryOptions = { includeHidden: true };

/**
 * Build query key for teams based on options. Every read names its options
 * (the plain list reads FULL_TEAM_LIST), so the key always carries them.
 */
export function buildTeamsQueryKey(options?: TeamsQueryOptions): (string | object)[] {
  const { enabled: _enabled, ...dataOptions } = options || {};
  return [TEAMS_QUERY_KEY, dataOptions];
}

/**
 * The full team list query, for code that awaits it outside a hook
 * (queryClient.fetchQuery). The same key and function useTeamsQuery uses for
 * the full list, so a caller shares its cache and its request: no second read.
 */
export const fullTeamListQuery = () => ({
  queryKey: buildTeamsQueryKey(FULL_TEAM_LIST),
  queryFn: () => fetchTeamsWithOptions(FULL_TEAM_LIST),
});
