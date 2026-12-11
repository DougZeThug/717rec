import { useQuery } from '@tanstack/react-query';

import { fetchSeasonOpponentHistory } from '@/services/matches/MatchReadService';
import type { SeasonOpponentData } from '@/types/seasonOpponentHistory';

export const useSeasonOpponentHistory = () => {
  return useQuery({
    queryKey: ['season-opponent-history'],
    queryFn: (): Promise<SeasonOpponentData | null> => fetchSeasonOpponentHistory(),
  });
};
