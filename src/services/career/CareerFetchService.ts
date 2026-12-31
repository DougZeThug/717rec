import { supabase } from '@/integrations/supabase/client';
import { fetchRealDivisionOverrides } from '@/services/divisions/RealDivisionService';
import { fetchAllPages } from '@/services/shared/pagination';
import { checkCareers } from '@/utils/career/careerCheck';
import { careerSource } from '@/utils/career/careerSource';
import { MatchData, PlayoffMatchData, SeasonStats } from '@/utils/career/types';
import { applyRealDivisions } from '@/utils/divisions/realDivisionOverrides';
import { handleDatabaseError } from '@/utils/errorHandler';
import { DEFAULT_DIVISION_WEIGHT } from '@/utils/rankingUtils/defaultDivisionWeight';
import { assertValidUuid } from '@/utils/validation';

import { CareerData, TeamDetailsArchive } from './CareerTypes';

/** Runs the seven independent career queries in parallel. */
const runCareerQueries = (teamId: string) =>
  Promise.all([
    // Get team's current division weight
    supabase.from('teams').select('divisions(division_weight)').eq('id', teamId).single(),
    // Get career stats from team_season_stats with division info and season_id
    supabase
      .from('team_season_stats')
      .select(
        `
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
        seasons!inner(name, start_date, is_archived, is_active, playoffs_active)
      `
      )
      .eq('team_id', teamId),
    // Get current season matches with opponent team info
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
      .or(`team1_id.eq.${teamId},team2_id.eq.${teamId}`)
      .eq('iscompleted', true),
    // Get archived matches for sweep rate and division records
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
      .or(`team1_id.eq.${teamId},team2_id.eq.${teamId}`)
      .eq('iscompleted', true),
    // Fetch historical team divisions from team_details_archive (authoritative
    // source for past seasons). Every team's rows, so it is paged: one
    // PostgREST response stops at 1,000 rows. (season_id, team_id) is unique.
    // fetchAllPages throws on an error itself.
    fetchAllPages(
      (from, to) =>
        supabase
          .from('team_details_archive')
          .select('team_id, season_id, divisionname')
          .order('season_id', { ascending: true })
          .order('team_id', { ascending: true })
          .range(from, to),
      'Failed to fetch team division history'
    ),
    // Get playoff matches with bracket information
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
      .or(`team1_id.eq.${teamId},team2_id.eq.${teamId}`)
      .not('winner_id', 'is', null),
    // Get the current active season (authoritative source). maybeSingle():
    // between seasons there is no row, and single() would answer 406.
    supabase.from('seasons').select('id').eq('is_active', true).maybeSingle(),
  ]);

type CareerQueryResults = Awaited<ReturnType<typeof runCareerQueries>>;

/**
 * A failed read must not look like "no stats yet", so every read throws.
 * The only quiet cases are "no row" answers on the two single-row reads: a
 * missing team row (PGRST116) or no active season (null data, no error) is a
 * valid empty state.
 */
const reportCareerQueryErrors = ([
  teamResult,
  seasonStatsResult,
  currentMatchesResult,
  archivedMatchesResult,
  _teamDetailsArchive, // paged: fetchAllPages throws on an error itself
  playoffMatchesResult,
  activeSeasonResult,
]: CareerQueryResults): void => {
  if (seasonStatsResult.error) {
    handleDatabaseError(seasonStatsResult.error, 'Failed to fetch team season stats');
  }

  if (teamResult.error && teamResult.error.code !== 'PGRST116') {
    handleDatabaseError(teamResult.error, 'Failed to fetch team');
  }
  if (currentMatchesResult.error) {
    handleDatabaseError(currentMatchesResult.error, 'Failed to fetch current matches');
  }
  if (archivedMatchesResult.error) {
    handleDatabaseError(archivedMatchesResult.error, 'Failed to fetch archived matches');
  }
  if (playoffMatchesResult.error) {
    handleDatabaseError(playoffMatchesResult.error, 'Failed to fetch playoff matches');
  }

  // Active season lookup: no row is a valid empty state (null data). PGRST116
  // now only means more than one active row, which stays quiet as before; any
  // other error must surface so callers don't silently render stale/empty data.
  if (activeSeasonResult.error && activeSeasonResult.error.code !== 'PGRST116') {
    handleDatabaseError(activeSeasonResult.error, 'Failed to fetch active season');
  }
};

/** Unique, non-empty bracket ids of the playoff matches, in first-seen order. */
const uniqueBracketIds = (playoffMatches: PlayoffMatchData[] | null): string[] => {
  if (!playoffMatches || playoffMatches.length === 0) return [];
  return [...new Set(playoffMatches.map((match) => match.bracket_id).filter(Boolean))] as string[];
};

/** Division weight and display name per bracket, for playoff tier classification. */
const fetchBracketDivisionInfo = async (
  bracketIds: string[]
): Promise<{ weights: Record<string, number>; displayNames: Record<string, string> }> => {
  const weights: Record<string, number> = {};
  const displayNames: Record<string, string> = {};
  if (bracketIds.length === 0) return { weights, displayNames };

  const { data: bracketData, error } = await supabase
    .from('brackets')
    .select(
      `
          id,
          divisions(division_weight, display_division)
        `
    )
    .in('id', bracketIds);

  if (error) handleDatabaseError(error, 'Failed to fetch bracket divisions');

  for (const bracket of bracketData ?? []) {
    const divisions = bracket.divisions as {
      division_weight: number;
      display_division: string | null;
    } | null;
    weights[bracket.id] = divisions?.division_weight || DEFAULT_DIVISION_WEIGHT;
    displayNames[bracket.id] = divisions?.display_division ?? '';
  }
  return { weights, displayNames };
};

/** Bracket -> season_id map (brackets with no season are left out), and bracket -> format. */
const fetchBracketSeasons = async (bracketIds: string[]) => {
  const bracketSeasonMap: Record<string, string> = {};
  const bracketFormats: Record<string, string | null> = {};
  if (bracketIds.length === 0) return { bracketSeasonMap, bracketFormats };

  const { data: bracketSeasonData, error } = await supabase
    .from('brackets')
    .select('id, season_id, format')
    .in('id', bracketIds);

  if (error) handleDatabaseError(error, 'Failed to fetch bracket seasons');

  for (const bracket of bracketSeasonData ?? []) {
    if (bracket.season_id) {
      bracketSeasonMap[bracket.id] = bracket.season_id;
    }
    bracketFormats[bracket.id] = bracket.format;
  }
  return { bracketSeasonMap, bracketFormats };
};

/** Lookup map: "teamId_seasonId" -> divisionname (from team_details_archive). */
const buildTeamDivisionMap = (archives: TeamDetailsArchive[] | null): Map<string, string> => {
  const teamDivisionMap = new Map<string, string>();
  for (const archive of archives ?? []) {
    if (archive.team_id && archive.season_id && archive.divisionname) {
      teamDivisionMap.set(`${archive.team_id}_${archive.season_id}`, archive.divisionname);
    }
  }
  return teamDivisionMap;
};

/**
 * Fetches all career-related data for a team in parallel.
 * Returns raw data that can be processed by calculation utilities.
 */
export const fetchCareerData = async (teamId: string): Promise<CareerData | null> => {
  assertValidUuid(teamId, 'teamId');

  // Fetch all independent queries in parallel. The real-division lookup never
  // throws, so it runs beside them.
  const [results, realDivisions] = await Promise.all([
    runCareerQueries(teamId),
    fetchRealDivisionOverrides(),
  ]);
  reportCareerQueryErrors(results);

  const [
    teamDataResult,
    seasonStatsResult,
    currentMatchesResult,
    archivedMatchesResult,
    allTeamDetailsArchive,
    playoffMatchesResult,
    activeSeasonResult,
  ] = results;

  const teamData = teamDataResult.data;
  const seasonStats = seasonStatsResult.data as SeasonStats[] | null;
  const currentMatches = currentMatchesResult.data as unknown as MatchData[] | null;
  const archivedMatches = archivedMatchesResult.data;
  const playoffMatches = playoffMatchesResult.data;
  const activeSeason = activeSeasonResult.data;

  // No default here: a team with no division or no weight is unrated (null). A stored 0 stays 0.
  const teamDivisionWeight = teamData?.divisions?.division_weight ?? null;

  // The two bracket lookups do not depend on each other, so they run together.
  const bracketIds = uniqueBracketIds(playoffMatches);
  const [
    { weights: bracketDivisionWeights, displayNames: bracketDivisionDisplayNames },
    { bracketSeasonMap, bracketFormats },
  ] = await Promise.all([fetchBracketDivisionInfo(bracketIds), fetchBracketSeasons(bracketIds)]);
  const currentSeasonId = activeSeason?.id || null;

  // The team's own results say whether its season records are still right. The same
  // check as the career rankings, which read every team.
  const checks = checkCareers(
    careerSource({
      seasonStats: (seasonStats ?? []).map((row) => ({ ...row, team_id: teamId })),
      currentMatches: currentMatches ?? [],
      archivedMatches: archivedMatches ?? [],
      playoffMatches: playoffMatches ?? [],
      bracketSeasonMap,
      bracketFormats,
      currentSeasonId,
    })
  );

  return {
    teamData,
    seasonStats,
    currentMatches,
    archivedMatches,
    playoffMatches,
    // A team moved to Hidden after it dropped out is filed under its real division.
    teamDivisionMap: applyRealDivisions(buildTeamDivisionMap(allTeamDetailsArchive), realDivisions),
    bracketDivisionWeights,
    bracketDivisionDisplayNames,
    bracketSeasonMap,
    teamDivisionWeight,
    // Use the authoritative active season from seasons table
    currentSeasonId,
    check: checks.get(teamId),
  };
};
