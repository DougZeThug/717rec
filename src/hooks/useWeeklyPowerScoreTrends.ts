import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  fetchWeeklyPowerScoreTrends,
  pickWeeklyPowerScoreTrends,
  type WeeklyPowerScoreTrends,
} from '@/services/rankings/RankingTrendsService';
import { TrendDirection } from '@/types/powerScoreTrends';

/**
 * One read for every direction and length: the home page's Team of the Week,
 * risers and faller used to run the same queries twice. Each caller picks its
 * slice in `select`. The key keeps the 'weekly-power-score-trends' root, which
 * a season rollover invalidates.
 */
export const useWeeklyPowerScoreTrends = (direction: TrendDirection = 'up', limit = 10) => {
  const select = useCallback(
    (data: WeeklyPowerScoreTrends) => pickWeeklyPowerScoreTrends(data, direction, limit),
    [direction, limit]
  );
  return useQuery({
    queryKey: ['weekly-power-score-trends'],
    queryFn: fetchWeeklyPowerScoreTrends,
    select,
  });
};
