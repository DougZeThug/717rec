import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';

import {
  computeAllTeamsTotals,
  computeCareerTableTotals,
} from '@/services/career/computeAllTeamsTotals';
import { Team } from '@/types';
import { CareerRanking } from '@/types/career';
import { TeamTotals } from '@/utils/career/types';
import { warnLog } from '@/utils/logger';

import { useTeamsQuery } from './teams';
import { fullTeamListQuery } from './teams/fullTeamListQuery';

interface CareerRankingsOptions {
  includeHidden?: boolean;
  /** False holds the career read back (a closed section). Default true. */
  enabled?: boolean;
  /**
   * The Standings career table (and the Record Book's career wins, which
   * share its cache) only. Its rows show the same numbers, read
   * without the archived matches and divisions behind sweep rate, clutch rate
   * and division records, which the table does not show: those fields are 0
   * here. A report card or a percentile must use the full read (the default).
   * Its own cache key, under the same root, and it starts before the team list
   * arrives (the list is awaited inside it).
   */
  tableOnly?: boolean;
}

/** One ranking row per team with totals, best career Power Score first. */
function toCareerRankings(teams: Team[], allTotals: Map<string, TeamTotals>): CareerRanking[] {
  const rankings: CareerRanking[] = [];

  for (const team of teams) {
    const totals = allTotals.get(team.id);

    if (!totals) {
      warnLog(`No career totals found for team: ${team.name}`);
      continue;
    }

    const totalCareerMatches = totals.career_match_wins + totals.career_match_losses;
    const careerWinPercentage =
      totalCareerMatches > 0 ? totals.career_match_wins / totalCareerMatches : 0;

    const totalCareerGames = totals.career_game_wins + totals.career_game_losses;
    const careerGameWinPercentage =
      totalCareerGames > 0 ? totals.career_game_wins / totalCareerGames : 0;

    const totalPlayoffMatches = totals.career_playoff_wins + totals.career_playoff_losses;
    const careerPlayoffWinPercentage =
      totalPlayoffMatches > 0 ? totals.career_playoff_wins / totalPlayoffMatches : 0;

    rankings.push({
      teamId: team.id,
      teamName: team.name,
      logoUrl: team.logoUrl,
      imageUrl: team.imageUrl,
      divisionName: team.divisionName,

      // Career match stats
      careerMatchWins: totals.career_match_wins,
      careerMatchLosses: totals.career_match_losses,
      careerWinPercentage,

      // Career game stats
      careerGameWins: totals.career_game_wins,
      careerGameLosses: totals.career_game_losses,
      careerGameWinPercentage,

      // Career playoff stats
      careerPlayoffWins: totals.career_playoff_wins,
      careerPlayoffLosses: totals.career_playoff_losses,
      careerPlayoffWinPercentage,

      // Achievements
      championships: totals.championships,
      runnerUps: totals.runner_ups,

      // Career sweep/clutch stats
      careerSweepRate: totals.career_sweep_rate,
      careerClutchWinPct: totals.career_clutch_win_pct,
      careerClutchGame3s: totals.career_clutch_game3s,

      // Career power score and meta stats
      careerPowerScore: totals.career_power_score,
      careerSos: totals.career_sos,
      playoffFinishes: totals.playoff_finishes?.length || 0,
      ...(totals.in_review && { inReview: totals.in_review }),
      seasonRecords: totals.season_records,
      ...(totals.check && { check: totals.check }),
    });
  }

  // Sort by career power score (descending)
  return rankings.sort((a, b) => b.careerPowerScore - a.careerPowerScore);
}

export function useCareerRankings(options?: CareerRankingsOptions) {
  const includeHidden = options?.includeHidden ?? false;
  const enabled = options?.enabled ?? true;
  const tableOnly = options?.tableOnly ?? false;
  const queryClient = useQueryClient();
  // Always the full list, Hidden teams too, so every caller shares ONE career
  // read. A team's career totals do not depend on which other teams are read.
  const {
    data: teams,
    isLoading: isLoadingTeams,
    error: teamsError,
    refetch: refetchTeams,
  } = useTeamsQuery({ includeHidden: true });

  const fullQuery = {
    queryKey: ['careerRankings', teams?.map((t) => t.id)],
    queryFn: async (): Promise<CareerRanking[]> => {
      if (!teams) return [];

      // Batch fetch: ~9 queries total instead of ~10 per team
      return toCareerRankings(teams, await computeAllTeamsTotals(teams));
    },
    enabled: enabled && Boolean(teams) && !isLoadingTeams && !teamsError,
  };

  // No team ids in this key: the reads start before the list arrives, and the
  // list is awaited inside, through the same teams query (one request). A score
  // save and a season rollover still invalidate it (the 'careerRankings'
  // root). A team added or removed does not change the key, so the effect
  // below asks again when the list holds a team the rows do not.
  const tableQuery = {
    queryKey: ['careerRankings', 'table'],
    queryFn: async (): Promise<CareerRanking[]> => {
      const { teams: listed, totals } = await computeCareerTableTotals(
        queryClient.fetchQuery(fullTeamListQuery())
      );
      return toCareerRankings(listed, totals);
    },
    enabled: enabled && !teamsError,
  };

  const query = useQuery({
    ...(tableOnly ? tableQuery : fullQuery),
    staleTime: 1000 * 60 * 10, // 10 minutes - career data is extremely static
  });

  useRefetchTableForNewTeams(tableOnly, tableQuery.enabled, teams, query);

  // The rankings query is disabled until the team list arrives, so it can never
  // report the team fetch's own failure: `error` stayed null and `data` stayed
  // undefined, which every consumer read as an empty league. Fold the
  // prerequisite's error, loading flag and refetch in here once, rather than
  // leaving each consumer to remember it. Raised in review of the B-36 fix.
  const mergedError = query.error ?? teamsError ?? null;

  // A caller that leaves Hidden teams out drops them here. The test is the team
  // list as it is NOW (the rule in fetchTeamsWithOptions), not the division
  // saved in the cached rankings: a team moved to Hidden keeps its id, so the
  // cache key does not change. Filtering keeps the order, best first.
  // The table rows were read for the list as it was then, so they are also cut
  // to the list as it is now: a team deleted since leaves. (The full read's key
  // holds the ids, so its rows always match the list.)
  const data = useMemo(() => {
    if (!query.data || !teams) return query.data;
    if (includeHidden && !tableOnly) return query.data;
    const shown = new Set(
      teams.filter((team) => includeHidden || team.divisionName !== 'Hidden').map((team) => team.id)
    );
    return query.data.filter((ranking) => shown.has(ranking.teamId));
  }, [includeHidden, tableOnly, query.data, teams]);

  /**
   * A narrow shape, deliberately, rather than the query object with fields
   * patched on top of it.
   *
   * This hook has a prerequisite: the rankings query stays disabled until the
   * team list arrives, so it can never report a team fetch's failure itself.
   * Merging that error in is necessary — without it a failed request read as an
   * empty league — but patching one field of a UseQueryResult left the rest
   * disagreeing with it: `isError` stayed false while `error` was set, and a
   * custom `refetch` handed back a stale result that reported no failure.
   *
   * Returning only what callers use ends that. Of its five consumers, three
   * take `error` and `refetch` as well as `data` and `isLoading` — the report
   * card, the GPA leaderboard and the career rankings table; `useLeaguePercentiles`
   * and `useMatchPrediction` take only `data` and `isLoading`. Anything outside
   * this shape is now a type error rather than a field that quietly
   * contradicts the others.
   */
  return {
    data,
    isLoading: isLoadingTeams || query.isLoading,
    error: mergedError,
    isError: mergedError !== null,
    /**
     * A retry action, not a fetch: it resolves with nothing. The outcome is
     * read from `error` on the next render, which is the one channel that
     * reports both this query's failure and its prerequisite's. Rejecting
     * instead would be worse — callers fire this from an onClick and do not
     * await it, so a rejection would surface as an unhandled promise.
     */
    refetch: async (): Promise<void> => {
      const teamsResult = await refetchTeams();
      // Still no team list: the rankings query remains disabled, so refetching
      // it would do nothing. It re-enables and runs itself once teams are back.
      if (teamsResult.error) return;
      await query.refetch();
    },
  };
}

/**
 * The table read's key holds no team ids, so a team added since it was read
 * would be missing until the cache went stale. When the team list holds an id
 * the rows do not, read again, once for each such set of ids: a team that
 * still has no totals after that (see toCareerRankings) does not loop.
 * `enabled` is the table query's own: a refetch ignores it, so a closed
 * section would otherwise start a read.
 */
function useRefetchTableForNewTeams(
  tableOnly: boolean,
  enabled: boolean,
  teams: Team[] | undefined,
  query: { data: CareerRanking[] | undefined; isFetching: boolean; refetch: () => Promise<unknown> }
) {
  const askedFor = useRef('');
  const { data, isFetching, refetch } = query;
  useEffect(() => {
    if (!tableOnly || !enabled || !teams || !data || isFetching) return;
    const read = new Set(data.map((ranking) => ranking.teamId));
    const missing = teams
      .filter((team) => !read.has(team.id))
      .map((team) => team.id)
      .sort()
      .join(',');
    if (!missing || missing === askedFor.current) return;
    askedFor.current = missing;
    refetch().catch(() => undefined);
  }, [tableOnly, enabled, teams, data, isFetching, refetch]);
}
