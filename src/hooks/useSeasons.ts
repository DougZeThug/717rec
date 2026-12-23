import { useQuery } from '@tanstack/react-query';

import { SeasonQueryService } from '@/services/seasons/SeasonQueryService';

export const useSeasons = () => {
  return useQuery({
    queryKey: ['seasons'],
    queryFn: SeasonQueryService.fetchSeasons,
    staleTime: 1000 * 60 * 10, // Cache for 10 minutes
  });
};

export const useActiveSeason = () => {
  return useQuery({
    queryKey: ['seasons', 'active'],
    queryFn: SeasonQueryService.fetchActiveSeason,
    staleTime: 1000 * 60 * 10, // Cache for 10 minutes
  });
};

export const usePlayoffActiveSeason = ({ enabled = true }: { enabled?: boolean } = {}) => {
  return useQuery({
    enabled,
    queryKey: ['seasons', 'playoff-active'],
    queryFn: SeasonQueryService.fetchPlayoffActiveSeason,
    staleTime: 1000 * 60 * 10, // Cache for 10 minutes
  });
};

export const useHistoricalSeasons = () => {
  return useQuery({
    queryKey: ['seasons', 'historical'],
    queryFn: SeasonQueryService.fetchHistoricalSeasons,
    staleTime: 1000 * 60 * 10, // Cache for 10 minutes
  });
};
