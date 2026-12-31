import { calculateCareerPowerScore } from '@/services/career/calculateCareerPowerScore';
import { BulkTeamCareerData, fetchAllTeamsCareerData } from '@/services/career/CareerService';
import { fetchCareerTableData } from '@/services/career/CareerTableFetchService';
import type { CareerData } from '@/services/career/CareerTypes';
import { Team } from '@/types';
import type { CareerCheck, SeasonRecords } from '@/types/career';
import {
  calculateCareerClutchRate,
  calculateCareerMatchStats,
  calculateCareerSOS,
  calculateDivisionRecords,
  calculatePlayoffStats,
  calculateSweepRate,
} from '@/utils/career';
import type { CareerClutchResult } from '@/utils/career/calculateClutchRate';
import { calculatePlayoffConsistency } from '@/utils/career/calculatePlayoffNarratives';
import { correctCareer, seasonRecords } from '@/utils/career/careerCheck';
import { isPlayedPlayoffMatch } from '@/utils/career/isPlayedPlayoffMatch';
import { playoffRecordBySeason } from '@/utils/career/playoffPlace';
import { DivisionRecords, PlayoffFinish, SweepRateResult, TeamTotals } from '@/utils/career/types';
import { errorLog } from '@/utils/logger';

interface CurrentTeamPowerData {
  power_score: number | null;
  career_power_score?: number | null;
  wins: number | null;
  losses: number | null;
}

/**
 * The two rows calculateCareerPowerScore reads from the database unless it is
 * handed them. Either BOTH are given or NEITHER is.
 */
interface PrefetchedPowerData {
  prefetchedSeasonStats: BulkTeamCareerData['seasonPowerScores'];
  prefetchedCurrentTeamData: CurrentTeamPowerData | null;
}

/**
 * What the table-only path (computeCareerTableTotals) gives for sweep, clutch
 * and division records: the same as a team with no matches. It has not read
 * the archived matches or the archived divisions those need, so a number
 * worked out from what it has would be wrong, not just smaller.
 */
const NO_SWEEPS: SweepRateResult = { career_sweeps: 0, career_sweep_rate: 0 };
const NO_CLUTCH: CareerClutchResult = {
  career_clutch_wins: 0,
  career_clutch_game3s: 0,
  career_clutch_win_pct: 0,
};
/** Sorts a finish with no stored place after every real one. */
const NO_PLACE = Number.MAX_SAFE_INTEGER;
const noDivisionRecords = (): DivisionRecords => ({
  competitive: { wins: 0, losses: 0 },
  intermediate: { wins: 0, losses: 0 },
  recreational: { wins: 0, losses: 0 },
});

const recordsOf = (seasonStats: CareerData['seasonStats']): SeasonRecords =>
  seasonRecords(
    (seasonStats ?? []).map((row) => ({
      seasonId: row.season_id ?? '',
      champion: row.champion === true,
      runnerUp: row.runner_up === true,
      playoffRank: row.playoff_rank ?? null,
      matchWins: row.match_wins ?? 0,
      matchLosses: row.match_losses ?? 0,
      gameWins: row.game_wins ?? 0,
      gameLosses: row.game_losses ?? 0,
    }))
  );

/**
 * The totals with the figures that the league's results give, where they deny a stored
 * season record. The Power Score stays as it is stored: `in_review` says that it is old.
 */
export const correctTotals = (totals: TeamTotals, check: CareerCheck | undefined): TeamTotals => {
  if (!check) return totals;
  const { inReview, ...figures } = correctCareer(
    {
      careerMatchWins: totals.career_match_wins,
      careerMatchLosses: totals.career_match_losses,
      careerGameWins: totals.career_game_wins,
      careerGameLosses: totals.career_game_losses,
      careerSweepRate: totals.career_sweep_rate,
      careerSos: totals.career_sos,
      careerPowerScore: totals.career_power_score,
      championships: totals.championships,
      runnerUps: totals.runner_ups,
    },
    check
  );
  return {
    ...totals,
    career_match_wins: figures.careerMatchWins,
    career_match_losses: figures.careerMatchLosses,
    career_game_wins: figures.careerGameWins,
    career_game_losses: figures.careerGameLosses,
    championships: figures.championships,
    runner_ups: figures.runnerUps,
    playoff_finishes: totals.playoff_finishes.map((finish) =>
      check.deniedSeasons.has(finish.season_id ?? '')
        ? { ...finish, rank: null, champion: false, runner_up: false }
        : finish
    ),
    ...(inReview && { in_review: inReview }),
    check,
  };
};

/**
 * Computes TeamTotals for one team from its career data. This is the ONE copy
 * of the arithmetic: the bulk path below (computeTotalsFromBulkData, behind the
 * career rankings) and the Team page hook (useTeamTotalsComputed) both call it.
 *
 * `prefetched` is the only thing the two callers do differently. The bulk path
 * already holds the season rows and the current-team row, so it hands them over
 * and calculateCareerPowerScore skips its two queries. The hook passes NOTHING,
 * and the function reads them itself. Do not pass `null` for "nothing" (and do
 * not write `?? null` on the way in): calculateCareerPowerScore uses prefetched
 * data only when BOTH arguments are not `undefined`, so `null` reads as "this
 * team has no rows" and silently drops the whole season history.
 * careerTotalsPaths.test.ts pins this.
 *
 * Every calculation here is pure except one: calculateCareerPowerScore. It
 * still reads the live division weights, so it can throw — and it throws for
 * every team at once, because they all await the same memoised fetch.
 * computeAllTeamsTotals below is where that matters.
 */
export async function computeTotalsFromCareerData(
  teamId: string,
  data: CareerData,
  prefetched?: PrefetchedPowerData,
  /** Skip sweep, clutch and division records (see NO_SWEEPS). */
  tableOnly = false
): Promise<TeamTotals> {
  const {
    seasonStats,
    currentMatches,
    archivedMatches,
    playoffMatches: allPlayoffMatches,
    teamDivisionMap,
    bracketDivisionWeights,
    bracketDivisionDisplayNames,
    bracketSeasonMap,
    teamDivisionWeight,
    currentSeasonId,
  } = data;

  // Every number here counts played matches only, the Career Power Score too
  // (as the SQL function calculate_career_power_score does). A bye is not a win.
  const playoffMatches = allPlayoffMatches?.filter(isPlayedPlayoffMatch) ?? null;

  // Calculate career match stats
  const matchStats = calculateCareerMatchStats({
    seasonStats,
    currentMatches,
    teamId,
    currentSeasonId,
    playoffMatches,
    bracketSeasonMap,
  });

  // Calculate playoff stats
  const playoffStats = calculatePlayoffStats({
    playoffMatches,
    bracketDivisionWeights,
    teamId,
  });

  // career_match_wins/losses already includes playoff matches (via the
  // v_team_season_agg view for historical seasons and explicit addition
  // for the current season), so we must NOT add career_playoff_* again.
  const totalMatches = matchStats.career_match_wins + matchStats.career_match_losses;

  const regularMatches = [
    ...(Array.isArray(currentMatches) ? currentMatches : []),
    ...(Array.isArray(archivedMatches) ? archivedMatches : []),
  ];

  const sweepStats = tableOnly
    ? NO_SWEEPS
    : calculateSweepRate({
        regularMatches,
        playoffMatches,
        teamId,
        totalMatches,
      });

  const clutchStats = tableOnly
    ? NO_CLUTCH
    : calculateCareerClutchRate({
        regularMatches,
        playoffMatches,
        teamId,
      });

  const career_sos = calculateCareerSOS(seasonStats);

  const division_records = tableOnly
    ? noDivisionRecords()
    : calculateDivisionRecords({
        currentMatches,
        archivedMatches,
        playoffMatches,
        teamDivisionMap,
        bracketDivisionWeights,
        bracketDivisionDisplayNames,
        teamId,
      });

  const championships = seasonStats?.filter((stat) => stat.champion).length || 0;
  const runner_ups = seasonStats?.filter((stat) => stat.runner_up).length || 0;

  const championshipDivisions =
    seasonStats?.filter((stat) => stat.champion).map((stat) => stat.division_name || 'Unknown') ||
    [];

  const runnerUpDivisions =
    seasonStats?.filter((stat) => stat.runner_up).map((stat) => stat.division_name || 'Unknown') ||
    [];

  const playoffRecords = playoffRecordBySeason(teamId, playoffMatches, bracketSeasonMap);

  // Every season with a stored place, and every CLOSED season with a playoff
  // match but no place (the list says "Place under review"). While the playoffs
  // still run, an empty place is not a gap, so that season waits.
  const playoff_finishes: PlayoffFinish[] =
    seasonStats
      ?.filter(
        (stat) =>
          stat.playoff_rank != null ||
          (stat.seasons?.is_archived && stat.season_id && playoffRecords.has(stat.season_id))
      )
      .map((stat) => ({
        rank: stat.playoff_rank,
        season_name: stat.seasons?.name || 'Unknown Season',
        division_name: stat.division_name || 'Unknown',
        season_start_date: stat.seasons?.start_date,
        season_id: stat.season_id,
        champion: stat.champion,
        runner_up: stat.runner_up,
        ...(stat.season_id && playoffRecords.get(stat.season_id)),
      }))
      .sort((a, b) => (a.rank ?? NO_PLACE) - (b.rank ?? NO_PLACE)) || [];

  // With pre-fetched data calculateCareerPowerScore skips its 2 DB queries
  const career_power_score = await calculateCareerPowerScore({
    teamId,
    championshipDivisions,
    runnerUpDivisions,
    careerPlayoffWins: playoffStats.career_playoff_wins,
    careerPlayoffLosses: playoffStats.career_playoff_losses,
    competitivePlayoffWins: playoffStats.competitive_playoff_wins,
    teamDivisionWeight,
    // Stored places only, as calculate_career_power_score reads them in the database.
    playoffDivisions: playoff_finishes
      .filter((finish) => finish.rank !== null)
      .map((finish) => finish.division_name),
    currentSeasonId,
    ...prefetched,
  });

  const playoff_consistency = calculatePlayoffConsistency(seasonStats, playoffRecords);

  return correctTotals(
    {
      ...matchStats,
      ...playoffStats,
      championships,
      runner_ups,
      playoff_finishes,
      career_power_score,
      ...sweepStats,
      ...clutchStats,
      career_sos,
      division_records,
      playoff_consistency,
      season_records: recordsOf(seasonStats),
    },
    data.check
  );
}

/**
 * Computes TeamTotals for a single team from pre-fetched bulk data. It hands the
 * bulk fetch's season rows and the Teams list's current-team row to the shared
 * core, so calculateCareerPowerScore skips its two queries. A team with no
 * current row passes `null`, which the function reads as "no rows".
 */
export function computeTotalsFromBulkData(
  teamId: string,
  data: BulkTeamCareerData,
  currentTeamPowerData: CurrentTeamPowerData | null,
  tableOnly = false
): Promise<TeamTotals> {
  return computeTotalsFromCareerData(
    teamId,
    data,
    {
      prefetchedSeasonStats: data.seasonPowerScores,
      prefetchedCurrentTeamData: currentTeamPowerData,
    },
    tableOnly
  );
}

/** Totals for each team from its bulk data. Shared by both paths below. */
async function computeTotalsForTeams(
  teams: Team[],
  bulkData: Map<string, BulkTeamCareerData>,
  tableOnly: boolean
): Promise<Map<string, TeamTotals>> {
  const teamIds = teams.map((t) => t.id);

  // Build power score lookup from the teams array (already fetched from v_team_details)
  const teamPowerDataMap = new Map<
    string,
    {
      power_score: number | null;
      career_power_score: number | null;
      wins: number | null;
      losses: number | null;
    }
  >();
  for (const team of teams) {
    teamPowerDataMap.set(team.id, {
      power_score: team.power_score ?? null,
      career_power_score: team.career_power_score ?? null,
      wins: team.wins ?? null,
      losses: team.losses ?? null,
    });
  }

  // Compute totals for each team. Mostly arithmetic on the bulk data above,
  // but not purely: the career power score reads the live division weights,
  // which is a database call and can throw.
  const results = new Map<string, TeamTotals>();
  let attempted = 0;
  let lastError: unknown = null;
  const promises = teamIds.map(async (teamId) => {
    const data = bulkData.get(teamId);
    if (!data) return;

    attempted++;
    try {
      const totals = await computeTotalsFromBulkData(
        teamId,
        data,
        teamPowerDataMap.get(teamId) || null,
        tableOnly
      );
      results.set(teamId, totals);
    } catch (error) {
      errorLog(`Error computing career totals for team ${teamId}:`, error);
      lastError = error;
    }
  });

  await Promise.all(promises);

  // One team dropping out is ordinary — it has data the others do not. Every
  // team dropping out is not: that is the division-weights read failing, and
  // the shared promise behind it rejects for all of them at once. Swallowing
  // it handed useCareerRankings an empty Map, which it reported as a league
  // with no teams: no error, no Try Again, and the query recorded as a success.
  // A failed fetch is not an empty one — the same rule as B-36, one layer down.
  if (attempted > 0 && results.size === 0) {
    throw lastError;
  }

  return results;
}

/**
 * Fetches and computes career totals for ALL teams in a small fixed number of queries.
 * Replaces the N+1 pattern of calling fetchTeamTotals per team.
 *
 * @param teams - Array of Team objects (from useTeamsQuery, includes power_score/wins/losses)
 * @returns Map from teamId → TeamTotals
 */
export const computeAllTeamsTotals = async (teams: Team[]): Promise<Map<string, TeamTotals>> => {
  const teamIds = teams.map((t) => t.id);

  // Single bulk fetch: ~9 queries total regardless of team count
  const bulkData = await fetchAllTeamsCareerData(teamIds);
  return computeTotalsForTeams(teams, bulkData, false);
};

/**
 * Career totals for the Standings career table only (fetchCareerTableData).
 * Every field the table shows is the same as computeAllTeamsTotals gives; sweep,
 * clutch and division records are left at 0 (NO_SWEEPS), so a report card or a
 * percentile must not read these.
 *
 * The team list comes in as a promise: the reads start before it arrives.
 * Returns the list too, so the caller builds its rows from the same teams.
 */
export const computeCareerTableTotals = async (
  teamsPromise: PromiseLike<Team[]>
): Promise<{ teams: Team[]; totals: Map<string, TeamTotals> }> => {
  const teamsReady = Promise.resolve(teamsPromise);
  const bulkData = await fetchCareerTableData(teamsReady.then((teams) => teams.map((t) => t.id)));
  const teams = await teamsReady;
  return { teams, totals: await computeTotalsForTeams(teams, bulkData, true) };
};
