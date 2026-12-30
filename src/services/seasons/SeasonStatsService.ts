import { BRACKET_FORMATS } from '@/constants/brackets';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { fetchChampionCardSources } from '@/services/seasonCard/fetchChampionCardSources';
import { type PlayoffRecord, playoffRecordBySeason } from '@/utils/career/playoffPlace';
import { handleDatabaseError } from '@/utils/errorHandler';
import { deniedSeasonOf, recordOf, seasonMatches } from '@/utils/seasonCard/trustBracket';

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
  seasons: Pick<Tables<'seasons'>, 'is_archived' | 'is_active' | 'playoffs_active'> | null;
};

/**
 * The decided playoff matches of one season, the last final of a bracket last.
 * One bracket has a few dozen matches, so a season stays far under PostgREST's
 * 1,000-row cap.
 */
const fetchPlayoffResults = async (seasonId: string) => {
  const { data, error } = await supabase
    .from('playoff_matches')
    // Two foreign keys join playoff_matches to brackets, so the embed names one.
    .select(
      'bracket_id, match_type, winner_id, loser_id, team1_id, team2_id, brackets!playoff_matches_bracket_id_fkey!inner(season_id, format)'
    )
    .eq('brackets.season_id', seasonId)
    .not('winner_id', 'is', null)
    .order('round')
    .order('position');

  if (error) handleDatabaseError(error, 'Failed to fetch season playoff records');
  return data ?? [];
};

type PlayoffResults = Awaited<ReturnType<typeof fetchPlayoffResults>>;

/** The playoff records of these teams, by team id. */
const readPlayoffRecords = (
  seasonId: string,
  teamIds: readonly string[],
  matches: PlayoffResults
): Map<string, PlayoffRecord> => {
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

/**
 * The teams whose stored place their own results deny, with the playoff record
 * those results hold: a final was corrected after the season closed. The finals only say whom to look at; the rule itself
 * reads all of that team's results (deniedSeasonOf), the same as its season card.
 * With nobody to look at, which is normal, nothing more is read.
 */
const findDeniedTeams = async (
  seasonId: string,
  rows: readonly SeasonStatsAccordionRow[],
  matches: PlayoffResults
): Promise<Map<string, PlayoffRecord>> => {
  const lastFinals = new Map(
    matches
      // In single elimination that half of the bracket is the third-place match.
      .filter(
        (row) => row.match_type === 'finals' && row.brackets.format === BRACKET_FORMATS.DOUBLE
      )
      .map((row) => [row.bracket_id, row])
  );
  const finals = [...lastFinals.values()];
  const suspects = rows
    .filter(({ team_id: id, champion, runner_up: isSecond }) =>
      finals.some((final) => {
        if (final.team1_id !== id && final.team2_id !== id) return false;
        return final.winner_id === id ? !champion && isSecond : champion;
      })
    )
    .map((row) => row.team_id);
  if (suspects.length === 0) return new Map();
  const sources = await fetchChampionCardSources(seasonId, suspects);
  return new Map(
    suspects
      .filter((teamId) => deniedSeasonOf(sources[teamId]) === seasonId)
      .map((teamId) => [
        teamId,
        recordOf(seasonMatches(sources[teamId], seasonId).filter((match) => match.playoff)),
      ])
  );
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
            seasons!inner(is_archived, is_active, playoffs_active)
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
    // was it not there? While the playoffs still run, an empty place is not a gap.
    const withoutPlace = rows
      .filter((row) => row.playoff_rank === null && row.seasons?.is_archived)
      .map((row) => row.team_id);
    // A closed season with a champion: do the results still hold the title?
    const hasTitle = rows.some(
      (row) =>
        row.champion && row.seasons?.is_active !== true && row.seasons?.playoffs_active !== true
    );
    const results = withoutPlace.length > 0 || hasTitle ? await fetchPlayoffResults(seasonId) : [];
    const denied = hasTitle ? await findDeniedTeams(seasonId, rows, results) : null;
    const playoffRecords = readPlayoffRecords(seasonId, withoutPlace, results);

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
      // The stored champion, runner_up and playoff_rank stay in the row as they
      // are: the History editor saves this row back.
      denied_place_record: denied?.get(item.team_id) ?? null,
      team_name: item.teams?.name || 'Unknown Team',
      team_logo_url: item.teams?.logo_url,
      team_image_url: item.teams?.image_url,
    }));

    return transformedData;
  },
};
