import { skipToken, useQuery } from '@tanstack/react-query';

import { fetchSeasonNight } from '@/services/history/SeasonNightService';

/** The finished matches of one league night in a past season. Without a season it reads nothing. */
export const useSeasonNight = (seasonId: string | undefined, nightKey: string) =>
  useQuery({
    // Under the season's own data on the History page, so both go stale together.
    queryKey: ['season-data', seasonId, 'night', nightKey],
    queryFn: seasonId ? () => fetchSeasonNight(seasonId, nightKey) : skipToken,
    staleTime: 10 * 60 * 1000,
  });
