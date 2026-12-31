import { useMemo } from 'react';

import { useRankingsData } from '@/hooks/rankings/useRankingsData';
import { useCareerRankings } from '@/hooks/useCareerRankings';
import { useTeamRankings } from '@/hooks/useTeamRankings';
import type { LetterGrade } from '@/types/reportCard';
import {
  collectCareerPopulations,
  collectSeasonPopulations,
  gradedCareerFigure,
  isCareerGradeable,
  isGradeable,
} from '@/utils/reportCardPopulations';
import { calculateGPA, GRADE_WEIGHTS, gradeAgainst } from '@/utils/reportCardUtils';
import {
  calculateLeagueMatchStats,
  EMPTY_LEAGUE_MATCH_STATS,
} from '@/utils/teamDetailsUtils/leagueMatchStats';

import { ReportCardMode } from './useTeamReportCard';

export interface LeaderboardEntry {
  teamId: string;
  teamName: string;
  logoUrl: string | null;
  /** `null` while a grade that it counts is under review: the team is at the foot, unranked. */
  gpa: number | null;
  /** `null` when the team has no measurable overall grade yet. */
  overallGrade: LetterGrade | null;
}

const CAREER_GRADES = {
  overall: ['careerPowerScore', 'powerScores'],
  consistency: ['careerWinPercentage', 'winPcts'],
  games: ['careerGameWinPercentage', 'gameWinPcts'],
  offense: ['careerSweepRate', 'sweepRates'],
  schedule: ['careerSos', 'sos'],
} as const;

/** Best GPA first; a team whose GPA is under review comes last. */
const byGpa = (a: LeaderboardEntry, b: LeaderboardEntry): number => (b.gpa ?? -1) - (a.gpa ?? -1);

export function useAllTeamReportCards(mode: ReportCardMode) {
  const {
    rankings,
    isLoading: isLoadingRankings,
    error: rankingsError,
    refetch: refetchRankings,
  } = useTeamRankings();
  // Deduped against the query useTeamRankings already runs — same key, no extra
  // request. It carries the real sweep and clutch figures for every team.
  const { latestMatches, matchesLoading, matchesError } = useRankingsData();
  const {
    data: careerRankingsData,
    isLoading: isLoadingCareer,
    error: careerError,
    refetch: refetchCareer,
  } = useCareerRankings({ includeHidden: true });

  // A failed fetch is not an empty league — without this the leaderboard would
  // rank every team on sweep rates of 0, and a failed career fetch would fall
  // through to "No data available yet." Raised in review of the B-36 fix.
  const error = mode === 'season' ? (matchesError ?? rankingsError ?? null) : (careerError ?? null);

  const leaderboard = useMemo((): LeaderboardEntry[] => {
    if (error) return [];
    if (mode === 'career') {
      const careerRankings = careerRankingsData || [];
      if (careerRankings.length === 0) return [];

      const populations = collectCareerPopulations(careerRankings);

      return (
        careerRankings
          // A team with no career match has no career GPA to list, for the same
          // reason the season loop below stops at `isGradeable`.
          .filter(isCareerGradeable)
          .map((team) => {
            const values = Object.entries(CAREER_GRADES).map(
              ([category, [figure, population]]) => ({
                weight: GRADE_WEIGHTS[category as keyof typeof CAREER_GRADES],
                value: gradedCareerFigure(team, careerRankings, figure),
                population: populations[population],
              })
            );
            const clutchGrade = gradeAgainst(
              team.careerClutchGame3s > 0 ? team.careerClutchWinPct : null,
              populations.clutchRates
            );
            const isInReview = values.some(({ value }) => value === null);
            const gpa = isInReview
              ? null
              : calculateGPA([
                  ...values.map(({ weight, value, population }) => ({
                    weight,
                    grade: gradeAgainst(value, population),
                  })),
                  { grade: clutchGrade, weight: GRADE_WEIGHTS.clutch },
                ]);

            return {
              teamId: team.teamId,
              teamName: team.teamName,
              logoUrl: team.logoUrl ?? null,
              gpa,
              overallGrade: gradeAgainst(
                gradedCareerFigure(team, careerRankings, 'careerPowerScore'),
                populations.powerScores
              ),
            };
          })
          .sort(byGpa)
      );
    }

    // Season mode
    if (!rankings || rankings.length === 0) return [];

    // Real sweep rates and clutch records, from the league match list. Sweep
    // rates used to be guessed from game win percentage — a monotone transform
    // of it, so the Offense grade was really just a restatement of the Games
    // grade — and every team was handed the same neutral clutch grade, which
    // still moved the GPA and so the order of this leaderboard.
    const matchStats = calculateLeagueMatchStats(latestMatches);
    const populations = collectSeasonPopulations(rankings, matchStats);

    const entries: LeaderboardEntry[] = [];

    for (const team of rankings) {
      // A team with no rating has no GPA to list. It used to appear with a grade
      // built from a power score of zero it never earned.
      if (!isGradeable(team)) continue;

      const teamStats = matchStats.get(team.teamId) ?? EMPTY_LEAGUE_MATCH_STATS;
      const overallGrade = gradeAgainst(team.powerScore, populations.powerScores);
      const clutchGrade = gradeAgainst(
        teamStats.game3Matches > 0 ? teamStats.clutchWinPct : null,
        populations.clutchRates
      );

      const gpa = calculateGPA([
        { grade: overallGrade, weight: GRADE_WEIGHTS.overall },
        {
          grade: gradeAgainst(team.winPercentage, populations.winPcts),
          weight: GRADE_WEIGHTS.consistency,
        },
        {
          grade: gradeAgainst(team.gameWinPercentage, populations.gameWinPcts),
          weight: GRADE_WEIGHTS.games,
        },
        {
          // No match stats means no sweep rate was measured: left out of the
          // average, as collectSeasonPopulations leaves it out of the population.
          grade: gradeAgainst(
            matchStats.has(team.teamId) ? teamStats.sweepRate : null,
            populations.sweepRates
          ),
          weight: GRADE_WEIGHTS.offense,
        },
        { grade: clutchGrade, weight: GRADE_WEIGHTS.clutch },
        { grade: gradeAgainst(team.sos, populations.sos), weight: GRADE_WEIGHTS.schedule },
      ]);

      entries.push({
        teamId: team.teamId,
        teamName: team.teamName,
        logoUrl: team.logoUrl ?? null,
        gpa,
        overallGrade,
      });
    }

    return entries.sort(byGpa);
  }, [rankings, latestMatches, careerRankingsData, mode, error]);

  return {
    leaderboard,
    isLoading: mode === 'season' ? isLoadingRankings || matchesLoading : isLoadingCareer,
    error,
    // Void-returning on purpose: the caller is an onClick, and it should not
    // have to discard a promise it has no use for.
    //
    // Retry has to clear whichever fetch failed, so it follows the mode.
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
