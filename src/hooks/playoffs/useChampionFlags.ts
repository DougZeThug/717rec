import { useQuery } from '@tanstack/react-query';

import { fetchChampionFlags } from '@/services/teamSeasonStats/fetchChampionFlags';

/**
 * Every stored title (team and season), for the playoff archive's champion
 * check. Under the 'team-season-results' root, so a score save marks it stale.
 */
export const useChampionFlags = () =>
  useQuery({
    queryKey: ['team-season-results', 'champions'],
    queryFn: fetchChampionFlags,
    staleTime: 10 * 60 * 1000,
  });
