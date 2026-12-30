import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useCareerRankings } from '@/hooks/useCareerRankings';
import { fetchCareerData } from '@/services/career/CareerService';
import {
  computeTotalsFromCareerData,
  correctTotals,
} from '@/services/career/computeAllTeamsTotals';
import { isCheckOf } from '@/utils/career/careerCheck';

/**
 * Reads one team's career and adds up its stored season records. Uses a database fetch +
 * the shared calculation core (the same one the career rankings use, see
 * computeTotalsFromCareerData). What the results say about the records stays apart: the
 * read of the whole league can know more.
 */
const readTeamTotals = async (teamId: string) => {
  const careerData = await fetchCareerData(teamId);

  if (!careerData) {
    return null;
  }

  const { check, ...stored } = careerData;
  // No prefetched rows on purpose: calculateCareerPowerScore reads the season
  // rows and the current-team row itself. Do not pass `null` here: it would be
  // read as "no rows" and drop the season history.
  return { totals: await computeTotalsFromCareerData(teamId, stored), check };
};

/**
 * Hook for fetching and computing team career totals, corrected where the results deny a
 * stored season record. The team's own results say so at once. The league's career read
 * (the ranks beside these figures) also sees what a correction did to other teams, so its
 * answer about the same records goes first, and both say the same.
 */
export const useTeamTotalsComputed = (teamId: string) => {
  const query = useQuery({
    queryKey: ['team-totals', teamId],
    queryFn: () => (teamId ? readTeamTotals(teamId) : Promise.resolve(null)),
    enabled: Boolean(teamId),
    gcTime: 10 * 60 * 1000, // Keep in cache for 10 minutes
    refetchOnMount: false, // Trust the cache
    refetchOnWindowFocus: false,
  });
  const { data: rankings } = useCareerRankings({
    includeHidden: true,
    enabled: Boolean(teamId),
  });

  const totals = useMemo(() => {
    if (!query.data) return query.data;
    const { totals: stored, check: own } = query.data;
    const league = rankings?.find((ranking) => ranking.teamId === teamId)?.check;
    const isSame = league && isCheckOf(league, stored.season_records);
    return correctTotals(stored, isSame ? league : own);
  }, [query.data, rankings, teamId]);

  return {
    totals,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
};
