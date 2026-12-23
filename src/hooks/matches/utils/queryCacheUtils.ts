import { QueryClient } from '@tanstack/react-query';

import { cacheLog } from '@/utils/logger';

/**
 * The first element of every query key whose data changes when a match result
 * changes. invalidateQueries matches by prefix, so 'teams' also covers
 * ['teams', seasonId]. A new query root must be added here or to the
 * NOT_MATCH_DERIVED list in __tests__/queryRootsClassified.test.ts.
 */
export const MATCH_RELATED_QUERY_ROOTS = [
  // Team records
  'teams',
  'team-details',
  'matches',
  'team-matches',
  'team-season-breakdown',
  'team-season-results', // the team page's last-season cards
  'team-badges',
  'all-team-badges',
  // Power Score and rankings
  'team-power-scores',
  'power-score-trends',
  'league-division-matchups',
  // Home-page recap
  'weekly-recap',
  // Career data
  'careerRankings',
  'all-teams-career-power-scores',
  'team-career-power-score',
  'team-totals', // career totals are computed from matches
  // Schedule and opponent data
  'season-opponent-history',
  'season-data', // History page data
  'record-book', // League Record Book (History) and the offseason edition (Insights)
  // Head-to-head data
  'head-to-head',
  'opponent-history',
  'batch-head-to-head',
  // Playoff data
  'bracket-data',
  // Live scoring
  'player-season-stats',
] as const;

/**
 * Marks every query that depends on match results as stale (teams, standings,
 * career stats, head-to-head, schedule, playoffs, live scoring) so screens
 * refetch after a match is created, scored or changed.
 */
export const invalidateMatchRelatedQueries = async (queryClient: QueryClient) => {
  cacheLog('Invalidating all match and team related queries...');

  const promises = MATCH_RELATED_QUERY_ROOTS.map((queryKey) =>
    queryClient.invalidateQueries({ queryKey: [queryKey] })
  );

  await Promise.all(promises);
  cacheLog('Query cache invalidation complete for:', MATCH_RELATED_QUERY_ROOTS.join(', '));
};

/**
 * Invalidates each given top-level query key in parallel and waits for all of
 * them to finish.
 */
export const batchInvalidateQueries = async (queryClient: QueryClient, keys: string[]) => {
  const promises = keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] }));
  await Promise.all(promises);
};
