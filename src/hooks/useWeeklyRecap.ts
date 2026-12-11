import { useQuery } from '@tanstack/react-query';

import { WeeklyRecapService } from '@/services/weeklyRecap/WeeklyRecapService';

export const useWeeklyRecap = () => {
  return useQuery({
    queryKey: ['weekly-recap'],
    queryFn: () => WeeklyRecapService.fetchWeeklyRecap(),
  });
};
