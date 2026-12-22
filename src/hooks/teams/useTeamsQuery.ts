import { useQuery, UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchTeamsWithOptions, type TeamsQueryOptions } from '@/services/teams/TeamFetchService';
import { Team } from '@/types';
import { liveRefetchInterval } from '@/utils/leagueNight';

// Shared empty array reference to avoid creating a new [] on every render
// (which would cause useEffect deps depending on this array to re-run forever).
const EMPTY_TEAMS: readonly Team[] = Object.freeze([]);

// Re-export for any consumers that import this type from here
export type { TeamsQueryOptions };

// Unified query key for teams
export const TEAMS_QUERY_KEY = 'teams' as const;

/** The full team list, Hidden teams included. */
const FULL_LIST: TeamsQueryOptions = { includeHidden: true };

/**
 * The plain list from the full one: the same rule fetchTeamsWithOptions uses
 * (a team whose division is Hidden is left out). Defined once at module level,
 * so TanStack keeps the same filtered array until the data changes.
 */
const dropHiddenTeams = (teams: Team[]): Team[] =>
  teams.filter((team) => team.divisionName !== 'Hidden');

/**
 * Build query key for teams based on options. Every read names its options
 * (the plain list reads FULL_LIST), so the key always carries them.
 */
function buildQueryKey(options?: TeamsQueryOptions): (string | object)[] {
  const { enabled: _enabled, ...dataOptions } = options || {};
  return [TEAMS_QUERY_KEY, dataOptions];
}

/**
 * Primary hook for fetching teams as an array
 * Uses TanStack Query for caching and deduplication
 */
export function useTeamsQuery(
  options?: TeamsQueryOptions,
  /** Poll once a minute on league night. For pages people watch for scores. */
  live = false
): UseQueryResult<Team[], Error> {
  // The plain team list is the full list (Hidden teams too) with the Hidden
  // ones left out, and the full list is asked for on the same pages (career
  // rankings, page metadata). Both used to send the same v_team_details read
  // under two cache keys. Now the plain list reads the full one and filters
  // it, so a page sends that read once.
  const sharesFullList = !options?.divisionId && !options?.includeHidden;
  return useQuery({
    queryKey: buildQueryKey(sharesFullList ? FULL_LIST : options),
    queryFn: () => fetchTeamsWithOptions(sharesFullList ? FULL_LIST : options),
    select: sharesFullList ? dropHiddenTeams : undefined,
    enabled: options?.enabled !== false, // Default to true unless explicitly disabled
    refetchInterval: live ? () => liveRefetchInterval() : false,
  });
}

/**
 * Hook that returns teams as a Record<string, Team> map for O(1) lookups
 * Internally uses useTeamsQuery for cache deduplication
 */
export function useTeamsMap(options?: TeamsQueryOptions): {
  teams: Record<string, Team>;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
} {
  const query = useTeamsQuery(options);

  const teamsMap = useMemo(() => {
    const map: Record<string, Team> = {};
    query.data?.forEach((team) => {
      map[team.id] = team;
    });
    return map;
  }, [query.data]);

  return {
    teams: teamsMap,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
}

/**
 * Hook that returns teams as an array with legacy-compatible API
 * Provides { teams, isLoading, fetchTeams } interface for backward compatibility
 */
export function useTeamsArray(options?: TeamsQueryOptions): {
  teams: Team[];
  isLoading: boolean;
  error: Error | null;
  /** The read failed and never loaded, so `teams` is empty because of it. */
  failedToLoad: boolean;
  fetchTeams: () => void;
} {
  const query = useTeamsQuery(options);

  return {
    teams: query.data ?? (EMPTY_TEAMS as Team[]),
    isLoading: query.isLoading,
    error: query.error,
    // `teams` is [] both when the list never loaded and when it loaded empty.
    // Only the first is a failure: a failed refresh keeps the list it had,
    // even an empty one. The same rule as the Home outage notice.
    failedToLoad: query.isError && query.data === undefined,
    fetchTeams: query.refetch,
  };
}
