import { useQuery } from '@tanstack/react-query';

import { fetchSeasonNight } from '@/services/history/SeasonNightService';

/** The finished matches of one league night in a past season. */
export const useSeasonNight = (seasonId: string, nightKey: string) =>
  useQuery({
    // Under the season's own data on the History page, so both go stale together.
    queryKey: ['season-data', seasonId, 'night', nightKey],
    queryFn: () => fetchSeasonNight(seasonId, nightKey),
    staleTime: 10 * 60 * 1000,
  });
