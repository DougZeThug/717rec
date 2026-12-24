import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { type PlayoffRecord, playoffRecordBySeason } from '@/utils/career/playoffPlace';
import { handleDatabaseError } from '@/utils/errorHandler';

type SeasonStatsAccordionRow = Pick<
  Tables<'team_season_stats'>,
  | 'team_id'
  | 'season_id'
  | 'match_wins'
  | 'match_losses'
  | 'game_wins'
  | 'game_losses'
  | 'sos'
  | 'power_score'
  | 'champion'
  | 'runner_up'
  | 'division_name'
  | 'playoff_rank'
> & {
  teams: Pick<Tables<'teams'>, 'name' | 'logo_url' | 'image_url'> | null;
  seasons: Pick<Tables<'seasons'>, 'is_archived'> | null;
};

/**
 * The playoff records of one season, by team. One bracket has a few dozen
 * matches, so a season stays far under PostgREST's 1,000-row cap.
 */
const fetchPlayoffRecords = async (
  seasonId: string,
  teamIds: readonly string[]
): Promise<Map<string, PlayoffRecord>> => {
  const { data, error } = await supabase
    .from('playoff_matches')
    // Two foreign keys join playoff_matches to brackets, so the embed names one.
    .select(
      'bracket_id, winner_id, loser_id, team1_id, team2_id, brackets!playoff_matches_bracket_id_fkey!inner(season_id)'
    )
    .eq('brackets.season_id', seasonId)
    .not('winner_id', 'is', null);

  if (error) handleDatabaseError(error, 'Failed to fetch season playoff records');

  const matches = data ?? [];
  const bracketSeasonMap = Object.fromEntries(
    matches.map((match) => [match.bracket_id ?? '', seasonId])
  );
  const records = new Map<string, PlayoffRecord>();
  for (const teamId of teamIds) {
    const record = playoffRecordBySeason(teamId, matches, bracketSeasonMap).get(seasonId);
    if (record) records.set(teamId, record);
  }
  return records;
};

export const SeasonStatsService = {
  // From SeasonAccordion.tsx (useSeasonData queryFn)
  fetchSeasonStatsForAccordion: async (seasonId: string) => {
    const { data, error } = await supabase
      .from('team_season_stats')
      .select(
        `
            team_id,
            season_id,
            match_wins,
            match_losses,
            game_wins,
            game_losses,
            sos,
            power_score,
            champion,
            runner_up,
            division_name,
            playoff_rank,
            teams:team_id (
              name,
              logo_url,
              image_url
            ),
            seasons!inner(is_archived)
          `
      )
      .eq('season_id', seasonId)
      .order('division_name', { ascending: true })
      .order('playoff_rank', { ascending: true, nullsFirst: false });

    if (error) {
      handleDatabaseError(error, 'Failed to fetch season stats');
    }

    const rows = (data || []) as SeasonStatsAccordionRow[];

    // A closed season with an empty place: did the team play in the playoffs, or
    // was it not there? Only then the matches are read. While the playoffs still
    // run, an empty place is not a gap.
    const withoutPlace = rows
      .filter((row) => row.playoff_rank === null && row.seasons?.is_archived)
      .map((row) => row.team_id);
    const playoffRecords =
      withoutPlace.length > 0
        ? await fetchPlayoffRecords(seasonId, withoutPlace)
        : new Map<string, PlayoffRecord>();

    // Transform the data structure
    const transformedData = rows.map((item) => ({
      team_id: item.team_id,
      season_id: item.season_id,
      match_wins: item.match_wins,
      match_losses: item.match_losses,
      game_wins: item.game_wins,
      game_losses: item.game_losses,
      sos: item.sos,
      power_score: item.power_score,
      champion: item.champion,
      runner_up: item.runner_up,
      division_name: item.division_name,
      playoff_rank: item.playoff_rank,
      unplaced_playoff_record: playoffRecords.get(item.team_id) ?? null,
      team_name: item.teams?.name || 'Unknown Team',
      team_logo_url: item.teams?.logo_url,
      team_image_url: item.teams?.image_url,
    }));

    return transformedData;
  },
};
