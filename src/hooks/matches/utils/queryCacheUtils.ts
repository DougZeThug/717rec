import { QueryClient } from '@tanstack/react-query';

import { cacheLog } from '@/utils/logger';

/**
 * Marks every query that depends on match results as stale (teams, standings,
 * career stats, head-to-head, schedule, playoffs, live scoring) so screens
 * refetch after a match is created, scored or changed.
 */
export const invalidateMatchRelatedQueries = async (queryClient: QueryClient) => {
  cacheLog('Invalidating all match and team related queries...');

  // Each name is the first element of a query key. invalidateQueries matches
  // by prefix, so 'teams' also covers ['teams', seasonId].
  const queriesToInvalidate = [
    // Team records
    'teams',
    'team-details',
    'matches',
    'team-matches',
    // Career data
    'careerRankings',
    'all-teams-career-power-scores',
    'team-career-power-score',
    'team-totals', // career totals are computed from matches
    // Schedule and opponent data
    'season-opponent-history',
    'season-data', // History page data
    // Head-to-head data
    'head-to-head',
    'opponent-history',
    'match-head-to-head',
    'batch-head-to-head',
    // Playoff data
    'bracket-data',
    // Live scoring
    'player-season-stats',
  ];

  const promises = queriesToInvalidate.map((queryKey) =>
    queryClient.invalidateQueries({ queryKey: [queryKey] })
  );

  await Promise.all(promises);
  cacheLog('Query cache invalidation complete for:', queriesToInvalidate.join(', '));
};

/**
 * Invalidates each given top-level query key in parallel and waits for all of
 * them to finish.
 */
export const batchInvalidateQueries = async (queryClient: QueryClient, keys: string[]) => {
  const promises = keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] }));
  await Promise.all(promises);
};
