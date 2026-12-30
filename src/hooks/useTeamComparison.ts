import { useMemo } from 'react';

import { Team } from '@/types';
import type { CareerReview } from '@/types/career';
import type { LastMeeting } from '@/types/headToHead';

import { useTeamTotalsComputed } from './career/useTeamTotalsComputed';
import { useOpponentHistory } from './useHeadToHead';
import { TeamPercentiles, useLeaguePercentiles } from './useLeaguePercentiles';

interface TeamTotalsData {
  career_match_wins: number;
  career_match_losses: number;
  career_game_wins: number;
  career_game_losses: number;
  career_playoff_wins: number;
  career_playoff_losses: number;
  championships: number;
  runner_ups: number;
  career_power_score: number;
  career_sweep_rate: number;
  career_sweeps: number;
  career_sos: number;
  division_records: {
    competitive: { wins: number; losses: number };
    intermediate: { wins: number; losses: number };
    recreational: { wins: number; losses: number };
  };
  in_review?: CareerReview;
}

export interface TeamComparisonSide {
  id: string;
  name: string;
  logoUrl: string | null;
  totals: TeamTotalsData | null;
  percentiles: TeamPercentiles | null;
  winPct: number;
  gameWinPct: number;
}

export interface TeamComparisonData {
  team1: TeamComparisonSide | null;
  team2: TeamComparisonSide | null;
  headToHead: {
    team1Wins: number;
    team2Wins: number;
    gameWins1: number;
    gameWins2: number;
    lastMet: LastMeeting | null;
    isFirstMeeting: boolean;
  } | null;
  /**
   * The record could not be read. Distinct from `headToHead` being null for a
   * genuine first meeting -- a failed read used to be reported as one.
   */
  headToHeadError: boolean;
  /**
   * A career totals read failed and that team has no totals to show. Without
   * this the page drew the career cards from `0-0` records. A failed refresh
   * that leaves old totals in place is not reported.
   */
  totalsError: boolean;
  /** Asks again for every totals read that failed. */
  retryTotals: () => void;
  isLoading: boolean;
}

export const useTeamComparison = (team1: Team | null, team2: Team | null): TeamComparisonData => {
  const {
    totals: totals1,
    isLoading: loading1,
    error: totalsError1,
    refetch: refetchTotals1,
  } = useTeamTotalsComputed(team1?.id ?? '');
  const {
    totals: totals2,
    isLoading: loading2,
    error: totalsError2,
    refetch: refetchTotals2,
  } = useTeamTotalsComputed(team2?.id ?? '');
  const { getTeamPercentiles, isLoading: loadingPercentiles } = useLeaguePercentiles();
  const {
    data: h2hHistory,
    isLoading: loadingH2H,
    error: h2hError,
  } = useOpponentHistory(team1?.id, team2?.id);
  const comparisonData = useMemo((): TeamComparisonData => {
    const isLoading = loading1 || loading2 || loadingPercentiles || loadingH2H;
    const totalsFailed1 = Boolean(team1) && Boolean(totalsError1) && !totals1;
    const totalsFailed2 = Boolean(team2) && Boolean(totalsError2) && !totals2;

    const buildTeamSide = (
      team: Team | null,
      totals: TeamTotalsData | null
    ): TeamComparisonSide | null => {
      if (!team) return null;

      const percentiles = getTeamPercentiles(team.id);
      const totalMatches = (totals?.career_match_wins || 0) + (totals?.career_match_losses || 0);
      const totalGames = (totals?.career_game_wins || 0) + (totals?.career_game_losses || 0);
      const winPct = totalMatches > 0 ? ((totals?.career_match_wins || 0) / totalMatches) * 100 : 0;
      const gameWinPct = totalGames > 0 ? ((totals?.career_game_wins || 0) / totalGames) * 100 : 0;

      return {
        id: team.id,
        name: team.name,
        logoUrl: team.logoUrl ?? null,
        totals,
        percentiles,
        winPct,
        gameWinPct,
      };
    };

    // Build head-to-head data
    let headToHead: {
      team1Wins: number;
      team2Wins: number;
      gameWins1: number;
      gameWins2: number;
      lastMet: LastMeeting | null;
      isFirstMeeting: boolean;
    } | null = null;
    if (h2hHistory?.summary) {
      const summary = h2hHistory.summary;
      headToHead = {
        team1Wins: summary.wins,
        team2Wins: summary.losses,
        gameWins1: summary.game_wins,
        gameWins2: summary.game_losses,
        lastMet: summary.last_met,
        isFirstMeeting: summary.matches_played === 0,
      };
    } else if (team1 && team2 && !loadingH2H && !h2hError) {
      // No rows = first meeting. A failed read is not: it used to land here too,
      // so two teams with a long history were told they had never played.
      headToHead = {
        team1Wins: 0,
        team2Wins: 0,
        gameWins1: 0,
        gameWins2: 0,
        lastMet: null,
        isFirstMeeting: true,
      };
    }

    return {
      team1: buildTeamSide(team1, totals1 ?? null),
      team2: buildTeamSide(team2, totals2 ?? null),
      headToHead,
      // Only when there is no record to show. TanStack Query keeps `data` and
      // sets `error` when a *refetch* fails after a good first fetch, so
      // reporting the error regardless would replace an already-rendered 7-3
      // with "could not be loaded" on any failed background refresh --
      // swapping one wrong claim for another. A known record wins.
      headToHeadError: headToHead === null && Boolean(h2hError) && Boolean(team1) && Boolean(team2),
      totalsError: totalsFailed1 || totalsFailed2,
      retryTotals: () => {
        if (totalsFailed1) refetchTotals1();
        if (totalsFailed2) refetchTotals2();
      },
      isLoading,
    };
  }, [
    team1,
    team2,
    totals1,
    totals2,
    totalsError1,
    totalsError2,
    refetchTotals1,
    refetchTotals2,
    getTeamPercentiles,
    loadingPercentiles,
    h2hHistory,
    h2hError,
    loading1,
    loading2,
    loadingH2H,
  ]);

  return comparisonData;
};
