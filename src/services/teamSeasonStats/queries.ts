import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/services/shared/pagination';
import { assertValidUuid } from '@/utils/validation';

import type { DivisionRelation, MatchRecord, PlayoffMatchRecord, SeasonStatRow } from './types';

export interface FetchSeasonBreakdownQueryResults {
  seasonStatsResult: { data: SeasonStatRow[] | null; error: unknown | null };
  allTeamSeasonStats: {
    team_id: string;
    season_id: string;
    division_name: string | null;
    playoff_rank: number | null;
  }[];
  currentMatchesResult: { data: (MatchRecord & { id: string })[] | null; error: unknown | null };
  archivedMatchesResult: { data: (MatchRecord & { id: string })[] | null; error: unknown | null };
  playoffMatchesResult: {
    data: (Omit<PlayoffMatchRecord, 'bracketInfo'> & { id: string })[] | null;
    error: unknown | null;
  };
}

/** Fetches the base and enrichment query results needed for a team's season breakdown. */
export const fetchSeasonBreakdownQueries = async (
  teamId: string
): Promise<FetchSeasonBreakdownQueryResults> => {
  assertValidUuid(teamId, 'teamId');

  const [
    seasonStatsResult,
    allTeamSeasonStats,
    currentMatchesResult,
    archivedMatchesResult,
    playoffMatchesResult,
  ] = await Promise.all([
    supabase
      .from('team_season_stats')
      .select(
        `
        season_id,
        match_wins,
        match_losses,
        game_wins,
        game_losses,
        sos,
        power_score,
        champion,
        runner_up,
        playoff_rank,
        division_name,
        seasons!inner(id, name, start_date, is_archived, is_active, playoffs_active)
      `
      )
      .eq('team_id', teamId)
      .order('seasons(start_date)', { ascending: false }),
    fetchAllPages(
      (from, to) =>
        supabase
          .from('team_season_stats')
          .select('team_id, season_id, division_name, playoff_rank')
          .order('season_id', { ascending: true })
          .order('team_id', { ascending: true })
          .range(from, to),
      'Failed to fetch all team season stats for division lookup'
    ),
    supabase
      .from('matches')
      .select(
        `
        id,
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
    supabase
      .from('matches_archive')
      .select(
        `
        id,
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
    supabase
      .from('playoff_matches')
      .select(
        `
        id,
        winner_id,
        loser_id,
        team1_score,
        team2_score,
        team1_id,
        team2_id,
        bracket_id
      `
      )
      .or(`team1_id.eq.${teamId},team2_id.eq.${teamId}`)
      .not('winner_id', 'is', null),
  ]);

  return {
    seasonStatsResult,
    allTeamSeasonStats,
    currentMatchesResult,
    archivedMatchesResult,
    playoffMatchesResult,
  };
};

/** Fetches bracket season and division metadata for playoff match enrichment. */
export const fetchBracketsByIds = async (bracketIds: string[]) => {
  if (bracketIds.length === 0) {
    return { data: [], error: null };
  }

  const { data, error } = await supabase
    .from('brackets')
    .select('id, season_id, uses_brackets_manager, divisions(division_weight)')
    .in('id', bracketIds);

  return {
    data:
      data?.map((bracket) => ({
        id: bracket.id,
        season_id: bracket.season_id,
        uses_brackets_manager: bracket.uses_brackets_manager,
        divisions: bracket.divisions as DivisionRelation | null,
      })) ?? null,
    error,
  };
};
