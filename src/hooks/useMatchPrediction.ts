import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { HeadToHeadData } from '@/hooks/useBatchHeadToHead';
import { fetchDivisionWeights } from '@/services/divisionWeightsCache';
import type { CareerRanking } from '@/types/career';
import { isInReview } from '@/utils/career/careerReview';
import type { HeadToHeadStats, PredictionResult, TeamStats } from '@/utils/predictions';
import { isUpset, predictMatch } from '@/utils/predictions';

import { useCareerRankings } from './useCareerRankings';

interface TeamDetails {
  team_id: string;
  name: string;
  division_id: string | null;
  power_score: number | null;
  sos: number | null;
}

interface UseMatchPredictionParams {
  team1Details: TeamDetails | null | undefined;
  team2Details: TeamDetails | null | undefined;
  isCompleted: boolean;
  winnerId?: string;
  /** H2H data from the batch hook. Null: no record, so the prediction uses no H2H. */
  prefetchedH2H: HeadToHeadData | null;
}

interface UseMatchPredictionResult {
  prediction: PredictionResult | null;
  isUpsetResult: boolean;
  isLoading: boolean;
}

/** The career figures a prediction uses. One under review is left out, not guessed. */
const careerStats = (career: CareerRanking | undefined) => {
  const known = (figure: 'careerPowerScore' | 'careerSos' | 'careerWinPercentage') =>
    career && !isInReview(career, figure) ? career[figure] : null;
  return {
    career_power_score: known('careerPowerScore'),
    career_sos: known('careerSos'),
    career_win_percentage: known('careerWinPercentage'),
  };
};

/**
 * Hook to compute match prediction and detect upsets
 *
 * For upcoming matches: returns prediction with probabilities
 * For completed matches: also determines if result was an upset
 *
 * Uses: 65% Career Performance + 25% Current Season + 10% Head-to-Head
 *
 * Head-to-head comes from the caller's batch read ('prefetchedH2H'); this hook
 * does not fetch it.
 */
export function useMatchPrediction({
  team1Details,
  team2Details,
  isCompleted,
  winnerId,
  prefetchedH2H,
}: UseMatchPredictionParams): UseMatchPredictionResult {
  // Fetch division weights (cached after first fetch)
  const { data: divisionWeights, isLoading: loadingDivisions } = useQuery({
    queryKey: ['divisionWeights'],
    queryFn: fetchDivisionWeights,
    staleTime: 1000 * 60 * 10, // 10 minutes - divisions rarely change
  });

  // Fetch career rankings (cached, used for career stats)
  const { data: careerRankings, isLoading: loadingCareer } = useCareerRankings();

  // Compute prediction using memoization to avoid recalculation
  const result = useMemo(() => {
    // Can't compute without team stats or division weights
    if (!team1Details || !team2Details || !divisionWeights) {
      return { prediction: null, isUpsetResult: false };
    }

    // Look up career stats for both teams
    const team1Career = careerRankings?.find((r) => r.teamId === team1Details.team_id);
    const team2Career = careerRankings?.find((r) => r.teamId === team2Details.team_id);

    const team1Stats: TeamStats = {
      // Current season stats
      power_score: team1Details.power_score,
      sos: team1Details.sos,
      division_id: team1Details.division_id,
      // Career stats
      ...careerStats(team1Career),
    };

    const team2Stats: TeamStats = {
      // Current season stats
      power_score: team2Details.power_score,
      sos: team2Details.sos,
      division_id: team2Details.division_id,
      // Career stats
      ...careerStats(team2Career),
    };

    // Prepare H2H data for prediction (if available)
    const h2hStats: HeadToHeadStats | null = prefetchedH2H
      ? {
          team1Wins: prefetchedH2H.team1Wins,
          team2Wins: prefetchedH2H.team2Wins,
          totalMatches: prefetchedH2H.totalMatches,
        }
      : null;

    const prediction = predictMatch(
      team1Stats,
      team2Stats,
      divisionWeights,
      team1Details.name,
      team2Details.name,
      h2hStats
    );

    // For completed matches, check if result was an upset
    let isUpsetResult = false;
    if (isCompleted && winnerId) {
      // Get the winner's probability
      const winnerProb = winnerId === team1Details.team_id ? prediction.probA : prediction.probB;
      isUpsetResult = isUpset(winnerProb);
    }

    return { prediction, isUpsetResult };
  }, [
    team1Details,
    team2Details,
    divisionWeights,
    careerRankings,
    prefetchedH2H,
    isCompleted,
    winnerId,
  ]);

  return {
    ...result,
    isLoading: loadingDivisions || loadingCareer,
  };
}
