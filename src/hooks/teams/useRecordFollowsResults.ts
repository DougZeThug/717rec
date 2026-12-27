import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import type { Match } from '@/types';

import { batchInvalidateQueries } from '../matches/utils/queryCacheUtils';
import { TEAMS_QUERY_KEY } from './fullTeamListQuery';

const resultKey = ({ id, winnerId, team1_game_wins, team2_game_wins }: Match) =>
  [id, winnerId, team1_game_wins, team2_game_wins].join(':');

/**
 * Reads the team's record and rank again as soon as a match result arrives or
 * changes. They come from other reads than the matches, so after an admin
 * confirmed a score on another device the page showed the new result beside
 * the old record.
 */
export const useRecordFollowsResults = (pastMatches: Match[], isLoading: boolean) => {
  const queryClient = useQueryClient();
  const results = pastMatches.map(resultKey).sort().join('|');
  const lastResults = useRef<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (lastResults.current !== null && lastResults.current !== results) {
      batchInvalidateQueries(queryClient, ['team-details', TEAMS_QUERY_KEY]).catch(() => undefined);
    }
    lastResults.current = results;
  }, [queryClient, results, isLoading]);
};
