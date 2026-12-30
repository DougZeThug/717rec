import { QUERY_STALE_TIMES } from '@/config/cache';
import { supabase } from '@/integrations/supabase/client';
import { fetchRealDivisionOverrides } from '@/services/divisions/RealDivisionService';
import { fetchDivisionWeightsByName } from '@/services/divisionWeightsCache';
import { fetchAllPages, SUPABASE_PAGE_SIZE } from '@/services/shared/pagination';
import { checkCareers } from '@/utils/career/careerCheck';
import { careerSource } from '@/utils/career/careerSource';
import { ArchivedMatchData, MatchData, PlayoffMatchData, SeasonStats } from '@/utils/career/types';
import { applyRealDivisions } from '@/utils/divisions/realDivisionOverrides';
import { handleDatabaseError } from '@/utils/errorHandler';
import { DEFAULT_DIVISION_WEIGHT } from '@/utils/rankingUtils/defaultDivisionWeight';

import { CareerData, TeamDetailsArchive } from './CareerTypes';

// ── Bulk fetching for all teams (fixes N+1 query pattern) ──────────────

// ── Module-level cache for bracket division weights & season map ────────
let bracketCache: {
  bracketDivisionWeights: Record<string, number>;
  bracketDivisionDisplayNames: Record<string, string>;
  bracketSeasonMap: Record<string, string>;
  bracketFormats: Record<string, string | null>;
  /** Every bracket id already queried — including ids the query returned no row
   *  for, so a deleted bracket isn't re-queried on every call. */
  queriedBracketIds: Set<string>;
  timestamp: number;
} | null = null;
const BRACKET_CACHE_TTL = QUERY_STALE_TIMES.STANDARD; // 5 minutes

/** Raw season stats row with team_id for grouping */
interface RawSeasonStatsRow {
  team_id: string;
  match_wins: number | null;
  match_losses: number | null;
  game_wins: number | null;
  game_losses: number | null;
  champion: boolean | null;
  runner_up: boolean | null;
  playoff_rank: number | null;
  sos: number | null;
  division_name: string | null;
  season_id: string | null;
  power_score: number | null;
  career_power_score: number | null;
  seasons: SeasonStats['seasons'];
}

/** Per-team data extracted from bulk queries, plus power score prefetch data */
export interface BulkTeamCareerData extends CareerData {
  /** Season stats with power_score included (for calculateCareerPowerScore) */
  seasonPowerScores: {
    power_score: number | null;
    career_power_score?: number | null;
    match_wins: number | null;
    match_losses: number | null;
    season_id: string | null;
  }[];
}

/**
 * Groups matches by team: each match appears in both team1's and team2's list.
 */
export function groupMatchesByTeam<T extends { team1_id: string | null; team2_id: string | null }>(
  matches: T[],
  teamIds: Set<string>
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const match of matches) {
    if (match.team1_id && teamIds.has(match.team1_id)) {
      let list = map.get(match.team1_id);
      if (!list) {
        list = [];
        map.set(match.team1_id, list);
      }
      list.push(match);
    }
    if (match.team2_id && teamIds.has(match.team2_id) && match.team2_id !== match.team1_id) {
      let list = map.get(match.team2_id);
      if (!list) {
        list = [];
        map.set(match.team2_id, list);
      }
      list.push(match);
    }
  }
  return map;
}

/** teamId → the team's current division weight, from a teams → divisions read. */
export function buildTeamDivisionWeights(
  teamDivisionsData: { id: string; divisions: unknown }[] | null
): Map<string, number | null> {
  const teamDivisionWeights = new Map<string, number | null>();
  for (const row of teamDivisionsData ?? []) {
    const divisions = row.divisions as { division_weight: number | null } | null;
    // No default: a team with no division or no weight is unrated (null). A stored 0 stays 0.
    teamDivisionWeights.set(row.id, divisions?.division_weight ?? null);
  }
  return teamDivisionWeights;
}

/**
 * Builds teamDivisionWeights (teamId → weight) and teamDivisionMap
 * ("teamId_seasonId" → divisionname) from raw query results. The real division
 * of a team that dropped out and was moved to Hidden replaces its Hidden name.
 */
function buildTeamDivisionMaps(
  teamDivisionsData: { id: string; divisions: unknown }[] | null,
  archiveData: TeamDetailsArchive[] | null,
  realDivisions: ReadonlyMap<string, string>
): { teamDivisionWeights: Map<string, number | null>; teamDivisionMap: Map<string, string> } {
  const teamDivisionWeights = buildTeamDivisionWeights(teamDivisionsData);

  const teamDivisionMap = new Map<string, string>();
  for (const archive of archiveData ?? []) {
    if (archive.team_id && archive.season_id && archive.divisionname) {
      teamDivisionMap.set(`${archive.team_id}_${archive.season_id}`, archive.divisionname);
    }
  }
  return {
    teamDivisionWeights,
    teamDivisionMap: applyRealDivisions(teamDivisionMap, realDivisions),
  };
}

/**
 * Groups season stats rows by team_id, filtering to only tracked teams.
 */
export function groupSeasonStats(
  data: unknown,
  teamIdSet: Set<string>
): Map<string, RawSeasonStatsRow[]> {
  const map = new Map<string, RawSeasonStatsRow[]>();
  for (const row of (data as RawSeasonStatsRow[]) ?? []) {
    if (!row.team_id || !teamIdSet.has(row.team_id)) continue;
    let list = map.get(row.team_id);
    if (!list) {
      list = [];
      map.set(row.team_id, list);
    }
    list.push(row);
  }
  return map;
}

/**
 * Fetches the given bracket ids and writes them into the supplied lookup maps.
 */
async function fetchBracketsInto(
  bracketIds: string[],
  bracketDivisionWeights: Record<string, number>,
  bracketDivisionDisplayNames: Record<string, string>,
  bracketSeasonMap: Record<string, string>,
  bracketFormats: Record<string, string | null>
): Promise<void> {
  if (bracketIds.length === 0) return;

  const { data: bracketData, error } = await supabase
    .from('brackets')
    .select('id, season_id, format, divisions(division_weight, display_division)')
    .in('id', bracketIds);

  // Throw before anything is written: a failed read must not be cached or
  // marked as queried, so the next call asks again.
  if (error) handleDatabaseError(error, 'Failed to fetch bracket lookups');

  for (const bracket of bracketData ?? []) {
    const divisions = bracket.divisions as {
      division_weight: number;
      display_division: string | null;
    } | null;
    bracketDivisionWeights[bracket.id] = divisions?.division_weight ?? DEFAULT_DIVISION_WEIGHT;
    bracketDivisionDisplayNames[bracket.id] = divisions?.display_division ?? '';
    if (bracket.season_id) bracketSeasonMap[bracket.id] = bracket.season_id;
    bracketFormats[bracket.id] = bracket.format;
  }
}

/**
 * Returns bracket lookup maps (division weights, display names, season map).
 * Uses a module-level cache keyed by TTL to avoid redundant DB queries. A cache
 * hit still fetches any bracket ids it has not seen before: a bracket created
 * within the TTL would otherwise be missing from the maps and fall back to the
 * 0.85 intermediate weight, undercounting competitive playoff wins.
 */
async function loadBracketLookups(allPlayoffMatches: PlayoffMatchData[]): Promise<{
  bracketDivisionWeights: Record<string, number>;
  bracketDivisionDisplayNames: Record<string, string>;
  bracketSeasonMap: Record<string, string>;
  bracketFormats: Record<string, string | null>;
}> {
  const now = Date.now();
  const requestedBracketIds = [
    ...new Set(allPlayoffMatches.map((m) => m.bracket_id).filter(Boolean)),
  ] as string[];

  if (bracketCache && now - bracketCache.timestamp < BRACKET_CACHE_TTL) {
    const cache = bracketCache;
    const missingIds = requestedBracketIds.filter((id) => !cache.queriedBracketIds.has(id));

    if (missingIds.length > 0) {
      await fetchBracketsInto(
        missingIds,
        cache.bracketDivisionWeights,
        cache.bracketDivisionDisplayNames,
        cache.bracketSeasonMap,
        cache.bracketFormats
      );
      // Record even ids with no matching row so they aren't re-queried every call.
      // The timestamp is left alone so merging never extends the cache's lifetime.
      for (const id of missingIds) cache.queriedBracketIds.add(id);
    }

    return {
      bracketDivisionWeights: cache.bracketDivisionWeights,
      bracketDivisionDisplayNames: cache.bracketDivisionDisplayNames,
      bracketSeasonMap: cache.bracketSeasonMap,
      bracketFormats: cache.bracketFormats,
    };
  }

  const bracketDivisionWeights: Record<string, number> = {};
  const bracketDivisionDisplayNames: Record<string, string> = {};
  const bracketSeasonMap: Record<string, string> = {};
  const bracketFormats: Record<string, string | null> = {};

  await fetchBracketsInto(
    requestedBracketIds,
    bracketDivisionWeights,
    bracketDivisionDisplayNames,
    bracketSeasonMap,
    bracketFormats
  );

  bracketCache = {
    bracketDivisionWeights,
    bracketDivisionDisplayNames,
    bracketSeasonMap,
    bracketFormats,
    queriedBracketIds: new Set(requestedBracketIds),
    timestamp: now,
  };
  return { bracketDivisionWeights, bracketDivisionDisplayNames, bracketSeasonMap, bracketFormats };
}

interface BracketLookupRow {
  id: string;
  season_id: string | null;
  format: string | null;
  divisions: { division_weight: number; display_division: string | null } | null;
}

/**
 * Reads every bracket (34 in Dec 2026) into the cache, beside the other career
 * reads, when the cache is empty or old. Before this, the bracket read waited
 * for the playoff matches to name their brackets: one more round trip at the
 * end of the Standings first row on a slow phone.
 *
 * Never throws. If it fails, nothing is cached and loadBracketLookups reads the
 * brackets it needs by id, as before, and reports a failure itself.
 */
export async function primeBracketCache(): Promise<void> {
  if (bracketCache && Date.now() - bracketCache.timestamp < BRACKET_CACHE_TTL) return;
  try {
    const rows = await fetchAllPages<BracketLookupRow>(
      (from, to) =>
        supabase
          .from('brackets')
          .select('id, season_id, format, divisions(division_weight, display_division)')
          .order('id', { ascending: true })
          .range(from, to) as unknown as PromiseLike<{
          data: BracketLookupRow[] | null;
          error: unknown;
        }>,
      'Failed to fetch bracket lookups'
    );
    const bracketDivisionWeights: Record<string, number> = {};
    const bracketDivisionDisplayNames: Record<string, string> = {};
    const bracketSeasonMap: Record<string, string> = {};
    const bracketFormats: Record<string, string | null> = {};
    for (const bracket of rows) {
      bracketDivisionWeights[bracket.id] =
        bracket.divisions?.division_weight ?? DEFAULT_DIVISION_WEIGHT;
      bracketDivisionDisplayNames[bracket.id] = bracket.divisions?.display_division ?? '';
      if (bracket.season_id) bracketSeasonMap[bracket.id] = bracket.season_id;
      bracketFormats[bracket.id] = bracket.format;
    }
    bracketCache = {
      bracketDivisionWeights,
      bracketDivisionDisplayNames,
      bracketSeasonMap,
      bracketFormats,
      queriedBracketIds: new Set(rows.map((bracket) => bracket.id)),
      timestamp: Date.now(),
    };
  } catch {
    // Left to loadBracketLookups, which asks by id and reports a failure.
  }
}

/** The season row columns every career read uses (includes power_score). */
const SEASON_STATS_COLUMNS = `
        team_id,
        match_wins,
        match_losses,
        game_wins,
        game_losses,
        champion,
        runner_up,
        playoff_rank,
        sos,
        division_name,
        season_id,
        power_score,
        career_power_score,
        seasons!inner(name, start_date, is_archived, is_active, playoffs_active)
      `;

/**
 * Every team_season_stats row of these teams, or of every team when `teamIds`
 * is null. One row per team and season, so (season_id, team_id) is a unique
 * order. The caller keeps only its own teams' rows (groupSeasonStats).
 */
export function readSeasonStats(teamIds: string[] | null) {
  return fetchAllPages((from, to) => {
    const query = supabase.from('team_season_stats').select(SEASON_STATS_COLUMNS);
    return (teamIds ? query.in('team_id', teamIds) : query)
      .order('season_id', { ascending: true })
      .order('team_id', { ascending: true })
      .range(from, to);
  }, 'Failed to fetch bulk team season stats');
}

/**
 * All completed playoff matches, then their brackets' lookups. The brackets
 * were read beside everything else (primeBracketCache), so this only reads a
 * bracket that was not there then.
 */
export function readPlayoffMatchesWithBrackets(bracketsPrimed: Promise<void>) {
  return fetchAllPages(
    (from, to) =>
      supabase
        .from('playoff_matches')
        .select(
          `
        winner_id,
        loser_id,
        team1_score,
        team2_score,
        team1_id,
        team2_id,
        bracket_id,
        round,
        position,
        match_type
      `
        )
        .not('winner_id', 'is', null)
        .order('id', { ascending: true })
        .range(from, to),
    'Failed to fetch bulk playoff matches'
  ).then(async (playoffMatches) => {
    await bracketsPrimed;
    return { playoffMatches, bracketLookups: await loadBracketLookups(playoffMatches) };
  });
}

/**
 * Active season (just one row). maybeSingle(): between seasons there is no
 * row, and single() would answer 406.
 */
export const readActiveSeason = () =>
  supabase.from('seasons').select('id').eq('is_active', true).maybeSingle();

/**
 * The active season id from readActiveSeason. No row is a valid empty state
 * (null). PGRST116 now only means more than one active row, which stays quiet
 * as before; any other error must surface so callers don't silently render
 * corrupted data.
 */
export function activeSeasonIdFrom(result: Awaited<ReturnType<typeof readActiveSeason>>) {
  if (result.error && result.error.code !== 'PGRST116') {
    handleDatabaseError(result.error, 'Failed to fetch active season');
  }
  return result.data?.id || null;
}

/** The career reads, grouped by team, that assembleCareerData puts together. */
interface CareerDataParts {
  teamIds: readonly string[];
  seasonStatsByTeam: Map<string, RawSeasonStatsRow[]>;
  currentMatchesByTeam: Map<string, MatchData[]>;
  archivedMatchesByTeam: Map<string, ArchivedMatchData[]>;
  playoffMatchesByTeam: Map<string, PlayoffMatchData[]>;
  teamDivisionWeights: Map<string, number | null>;
  teamDivisionMap: Map<string, string>;
  bracketLookups: Awaited<ReturnType<typeof loadBracketLookups>>;
  currentSeasonId: string | null;
  /** What the results say about the season records. The table read has too few of them. */
  checks?: ReturnType<typeof checkCareers>;
}

/** One BulkTeamCareerData per team id, from the grouped career reads. */
export function assembleCareerData({
  teamIds,
  seasonStatsByTeam,
  currentMatchesByTeam,
  archivedMatchesByTeam,
  playoffMatchesByTeam,
  teamDivisionWeights,
  teamDivisionMap,
  bracketLookups,
  currentSeasonId,
  checks,
}: CareerDataParts): Map<string, BulkTeamCareerData> {
  const { bracketDivisionWeights, bracketDivisionDisplayNames, bracketSeasonMap } = bracketLookups;
  const result = new Map<string, BulkTeamCareerData>();

  for (const teamId of teamIds) {
    const rawStats = seasonStatsByTeam.get(teamId) || [];
    // Strip team_id and power_score for the SeasonStats interface consumed by calculation functions
    const seasonStats: SeasonStats[] = rawStats.map(({ team_id: _tid, ...rest }) => rest);
    // Extract power score data for calculateCareerPowerScore
    const seasonPowerScores = rawStats
      .filter((s) => s.power_score !== null)
      .map((s) => ({
        power_score: s.power_score,
        career_power_score: s.career_power_score,
        match_wins: s.match_wins,
        match_losses: s.match_losses,
        season_id: s.season_id,
      }));

    result.set(teamId, {
      teamData: {
        divisions: { division_weight: teamDivisionWeights.get(teamId) ?? null },
      },
      seasonStats,
      currentMatches: currentMatchesByTeam.get(teamId) || null,
      archivedMatches: archivedMatchesByTeam.get(teamId) || null,
      playoffMatches: playoffMatchesByTeam.get(teamId) || null,
      teamDivisionMap,
      bracketDivisionWeights,
      bracketDivisionDisplayNames,
      bracketSeasonMap,
      teamDivisionWeight: teamDivisionWeights.get(teamId) ?? null,
      currentSeasonId,
      check: checks?.get(teamId),
      seasonPowerScores,
    });
  }

  return result;
}

/**
 * Fetches career data for ALL teams in a small fixed number of queries (~9 total),
 * instead of ~10 queries per team. Returns a Map from teamId → BulkTeamCareerData.
 * The Standings career table uses a lighter copy: fetchCareerTableData.
 */
export const fetchAllTeamsCareerData = async (
  teamIds: string[]
): Promise<Map<string, BulkTeamCareerData>> => {
  if (teamIds.length === 0) {
    return new Map();
  }

  const teamIdSet = new Set(teamIds);
  const bracketsPrimed = primeBracketCache();

  // 1. Fetch all data in parallel (~7-9 queries total regardless of team count).
  // The many-row reads are paged: PostgREST stops one response at 1,000 rows,
  // and matches_archive alone holds more, so an unpaged read silently dropped
  // the rest. Every paged read orders by a unique key first (fetchAllPages).
  // Each read throws on an error: a failed read must not look like "no stats yet".
  const [
    allTeamDivisionsResult,
    allSeasonStats,
    allMatches,
    allArchivedMatches,
    allTeamDetailsArchive,
    { playoffMatches: allPlayoffMatches, bracketLookups },
    activeSeasonResult,
    realDivisions,
  ] = await Promise.all([
    // All teams with division weights
    supabase.from('teams').select('id, divisions(division_weight)').in('id', teamIds),
    // All team_season_stats of these teams
    readSeasonStats(teamIds),
    // All completed matches with team division info
    fetchAllPages(
      (from, to) =>
        supabase
          .from('matches')
          .select(
            `
        winner_id,
        loser_id,
        team1_game_wins,
        team2_game_wins,
        team1_id,
        team2_id,
        season_id,
        team1:teams!matches_team1_id_fkey(id, divisions(name)),
        team2:teams!matches_team2_id_fkey(id, divisions(name))
      `
          )
          .eq('iscompleted', true)
          .order('id', { ascending: true })
          .range(from, to),
      'Failed to fetch bulk matches'
    ),
    // All completed archived matches
    fetchAllPages(
      (from, to) =>
        supabase
          .from('matches_archive')
          .select(
            `
        winner_id,
        loser_id,
        team1_game_wins,
        team2_game_wins,
        team1_id,
        team2_id,
        season_id
      `
          )
          .eq('iscompleted', true)
          .order('id', { ascending: true })
          .range(from, to),
      'Failed to fetch bulk archived matches',
      SUPABASE_PAGE_SIZE,
      // Archived matches pass one page (1,680 rows in Dec 2026): ask for two
      // windows at once instead of one after the other.
      2
    ),
    // All team details archive — unfiltered so opponent division history is
    // available for division records. (season_id, team_id) is unique
    // (index team_details_archive_season_team_unique).
    fetchAllPages(
      (from, to) =>
        supabase
          .from('team_details_archive')
          .select('team_id, season_id, divisionname')
          .order('season_id', { ascending: true })
          .order('team_id', { ascending: true })
          .range(from, to),
      'Failed to fetch bulk team division history'
    ),
    readPlayoffMatchesWithBrackets(bracketsPrimed),
    readActiveSeason(),
    // Real division of dropped-out teams: one read for the whole run, never throws
    fetchRealDivisionOverrides(),
    // The career Power Score reads the division weights next
    // (calculateCareerPowerScore). Start that memoised read now so it does not
    // wait for these to finish. A failure here is ignored: the real read then
    // asks again and reports it.
    fetchDivisionWeightsByName().catch(() => undefined),
  ]);

  if (allTeamDivisionsResult.error) {
    handleDatabaseError(allTeamDivisionsResult.error, 'Failed to fetch bulk team divisions');
  }

  // 2. Build shared lookup maps (computed once, shared across all teams)
  const { teamDivisionWeights, teamDivisionMap } = buildTeamDivisionMaps(
    allTeamDivisionsResult.data,
    allTeamDetailsArchive,
    realDivisions
  );

  const currentSeasonId = activeSeasonIdFrom(activeSeasonResult);

  // A result corrected after its season closed leaves the stored record old. Every
  // result is here already, so all careers are checked in one go.
  const checks = checkCareers(
    careerSource({
      seasonStats: allSeasonStats,
      currentMatches: allMatches,
      archivedMatches: allArchivedMatches,
      playoffMatches: allPlayoffMatches,
      bracketSeasonMap: bracketLookups.bracketSeasonMap,
      bracketFormats: bracketLookups.bracketFormats,
      currentSeasonId,
    })
  );

  // 3. Group per-team data from bulk results, 4. with the bracket lookup maps
  // (cache-backed) read alongside the playoff matches above, 5. into
  // per-team CareerData.
  return assembleCareerData({
    teamIds,
    seasonStatsByTeam: groupSeasonStats(allSeasonStats, teamIdSet),
    currentMatchesByTeam: groupMatchesByTeam(allMatches as unknown as MatchData[], teamIdSet),
    archivedMatchesByTeam: groupMatchesByTeam(allArchivedMatches as ArchivedMatchData[], teamIdSet),
    playoffMatchesByTeam: groupMatchesByTeam(allPlayoffMatches as PlayoffMatchData[], teamIdSet),
    teamDivisionWeights,
    teamDivisionMap,
    bracketLookups,
    currentSeasonId,
    checks,
  });
};
