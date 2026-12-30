import { useMemo } from 'react';

import { useRankingsData } from '@/hooks/rankings/useRankingsData';
import { useCareerRankings } from '@/hooks/useCareerRankings';
import { useTeamRankings } from '@/hooks/useTeamRankings';
import type { CareerFigure } from '@/types/career';
import {
  collectCareerPopulations,
  collectSeasonPopulations,
  gradedCareerFigure,
  isCareerGradeable,
  isGradeable,
} from '@/utils/reportCardPopulations';
import {
  calculateGPA,
  GRADE_WEIGHTS,
  gradeCategoryAgainst as gradeAgainst,
  TeamGrades,
} from '@/utils/reportCardUtils';
import {
  calculateLeagueMatchStats,
  EMPTY_LEAGUE_MATCH_STATS,
} from '@/utils/teamDetailsUtils/leagueMatchStats';

export type ReportCardMode = 'season' | 'career';

// The weights and the grading helper live in `@/utils/reportCardUtils`, a leaf
// the services can import too — the weekly recap grades a frozen week through
// the same rules.

const buildGrades = (categories: Omit<TeamGrades, 'gpa'>): TeamGrades => ({
  ...categories,
  gpa: Object.values(categories).some((category) => category.isInReview)
    ? null
    : calculateGPA([
        { grade: categories.overall.grade, weight: GRADE_WEIGHTS.overall },
        { grade: categories.consistency.grade, weight: GRADE_WEIGHTS.consistency },
        { grade: categories.games.grade, weight: GRADE_WEIGHTS.games },
        { grade: categories.offense.grade, weight: GRADE_WEIGHTS.offense },
        { grade: categories.clutch.grade, weight: GRADE_WEIGHTS.clutch },
        { grade: categories.schedule.grade, weight: GRADE_WEIGHTS.schedule },
      ]),
});

export function useTeamReportCard(teamId: string | undefined, mode: ReportCardMode = 'season') {
  const {
    rankings,
    isLoading: isLoadingRankings,
    error: rankingsError,
    refetch: refetchRankings,
  } = useTeamRankings();
  // The league-wide match list. Same React Query key as the one useTeamRankings
  // already runs, so this is deduped — no extra request. It is what makes a real
  // sweep rate and clutch record available for every team, not just this one.
  const { latestMatches, matchesLoading, matchesError } = useRankingsData();
  const {
    data: careerRankingsData,
    isLoading: isLoadingCareer,
    error: careerError,
    refetch: refetchCareer,
  } = useCareerRankings({ includeHidden: true });

  // A failed fetch is not "no data". Without this the match list arrives as
  // undefined, every team's sweep rate reads 0 and no team has a clutch rate, so
  // the card shows Offense F and Clutch "–" for everyone as though it had
  // loaded. Career mode needs the same treatment: its own fetch can fail too.
  // Raised in review of the B-36 fix.
  const error = mode === 'season' ? (matchesError ?? rankingsError ?? null) : (careerError ?? null);

  const grades = useMemo((): TeamGrades | null => {
    if (!teamId) return null;
    if (error) return null;

    if (mode === 'career') {
      const careerRankings = careerRankingsData || [];
      if (careerRankings.length === 0) return null;

      const teamCareer = careerRankings.find((r) => r.teamId === teamId);
      if (!teamCareer) return null;
      // Never played a career match, so there is nothing to grade. Same reason
      // the season branch below stops at `isGradeable`: six grades built from
      // zeroes the team never earned are worse than the card's "play some
      // matches first" panel.
      if (!isCareerGradeable(teamCareer)) return null;

      const populations = collectCareerPopulations(careerRankings);
      const gradeCareer = (
        label: string,
        description: string,
        figure: CareerFigure,
        population: number[]
      ) => {
        const value = gradedCareerFigure(teamCareer, careerRankings, figure);
        const category = gradeAgainst(label, description, value, population);
        return value === null ? { ...category, isInReview: true } : category;
      };

      return buildGrades({
        overall: gradeCareer(
          'Overall',
          'Career power score ranking',
          'careerPowerScore',
          populations.powerScores
        ),
        offense: gradeCareer(
          'Offense',
          'Career sweep rate',
          'careerSweepRate',
          populations.sweepRates
        ),
        clutch: gradeAgainst(
          'Clutch',
          'Career game 3 win rate',
          teamCareer.careerClutchGame3s > 0 ? teamCareer.careerClutchWinPct : null,
          populations.clutchRates
        ),
        schedule: gradeCareer(
          'Schedule',
          'Career strength of schedule',
          'careerSos',
          populations.sos
        ),
        consistency: gradeCareer(
          'Consistency',
          'Career win rate',
          'careerWinPercentage',
          populations.winPcts
        ),
        games: gradeCareer(
          'Games',
          'Career game win rate',
          'careerGameWinPercentage',
          populations.gameWinPcts
        ),
      });
    }

    // Season mode
    if (!rankings || rankings.length === 0) return null;

    const teamRanking = rankings.find((r) => r.teamId === teamId);
    if (!teamRanking) return null;
    // No rating, nothing to grade. The card shows its "play some matches first"
    // panel rather than six grades built from zeroes the team never earned.
    if (!isGradeable(teamRanking)) return null;

    // Real sweep rates and clutch records for the whole league, from the match
    // list above. The sweep rate of every team but this one used to be guessed
    // from its game win percentage, so a team was graded against estimates.
    const matchStats = calculateLeagueMatchStats(latestMatches);
    const teamStats = matchStats.get(teamId) ?? EMPTY_LEAGUE_MATCH_STATS;

    const populations = collectSeasonPopulations(rankings, matchStats);

    return buildGrades({
      overall: gradeAgainst(
        'Overall',
        'Combined power score ranking',
        teamRanking.powerScore,
        populations.powerScores
      ),
      offense: gradeAgainst(
        'Offense',
        'Dominance in matches (sweep rate)',
        // No match stats means no sweep rate was measured, so it is not
        // graded, as collectSeasonPopulations leaves it out of the population.
        matchStats.has(teamId) ? teamStats.sweepRate : null,
        populations.sweepRates
      ),
      clutch: gradeAgainst(
        'Clutch',
        'Performance in close matches (game 3)',
        teamStats.game3Matches > 0 ? teamStats.clutchWinPct : null,
        populations.clutchRates
      ),
      schedule: gradeAgainst(
        'Schedule',
        'Strength of opponents faced',
        teamRanking.sos,
        populations.sos
      ),
      consistency: gradeAgainst(
        'Consistency',
        'Win rate reliability',
        teamRanking.winPercentage,
        populations.winPcts
      ),
      games: gradeAgainst(
        'Games',
        'Individual game win rate',
        teamRanking.gameWinPercentage,
        populations.gameWinPcts
      ),
    });
  }, [teamId, rankings, latestMatches, careerRankingsData, mode, error]);

  return {
    grades,
    isLoading: mode === 'season' ? isLoadingRankings || matchesLoading : isLoadingCareer,
    error,
    // Void-returning on purpose: the caller is an onClick, and it should not
    // have to discard a promise it has no use for.
    //
    // Retry has to clear whichever fetch failed. Refetching only the match list
    // left a rankings failure stuck in the error state until a page reload.
    retry: () => {
      if (mode === 'career') {
        // No `void`: the hook's refetch is a retry action that resolves with
        // nothing, so there is no promise here worth discarding.
        refetchCareer();
        return;
      }
      // Covers the team list and, through the same query key, the match list —
      // useTeamRankings' own refetch does both, so calling refetchMatches here
      // as well would only start a second fetch of the same query.
      refetchRankings().catch(() => undefined);
    },
  };
}
