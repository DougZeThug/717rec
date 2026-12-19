import { supabase } from '@/integrations/supabase/client';
import { fetchCompletedPlayoffMatchesForSeason } from '@/services/brackets/read/PlayoffSeasonMatchService';
import { SeasonQueryService } from '@/services/seasons/SeasonQueryService';
import { Match } from '@/types';
import { handleDatabaseError } from '@/utils/errorHandler';
import { transformDatabaseMatches } from '@/utils/matchTransformers';
import { buildOrderedMatchesForStreaks } from '@/utils/rankingUtils/buildOrderedMatchesForStreaks';

/** All regular-season matches, newest first, with the columns rankings need. */
const fetchRegularMatches = async (): Promise<Match[]> => {
  const { data, error } = await supabase
    .from('matches')
    .select(
      'id, team1_id, team2_id, team1_score, team2_score, date, location, iscompleted, winner_id, loser_id, round_number, position, bracket_id, match_type, next_match_id, next_loser_match_id, best_of, team1_game_wins, team2_game_wins, created_at'
    )
    .order('date', { ascending: false });

  if (error) handleDatabaseError(error, 'Failed to fetch rankings data');
  return transformDatabaseMatches(data ?? [], { normalizeDate: false });
};

/** The completed playoff games of the season the standings show, or none. */
const fetchStandingsPlayoffMatches = async () => {
  // Which season's bracket belongs in the standings. The active season normally,
  // but partial_archive_season clears is_active while setting playoffs_active, so
  // between the regular season being archived and the playoffs being finalized the
  // active-season lookup finds nothing — and the bracket would drop out of the
  // streak column. Active first, so a newly activated season correctly keeps the
  // outgoing season's bracket out of its own standings — the opposite order from
  // usePlayoffPageData, deliberately: that page is showing the bracket, so it
  // prefers the season still playing one. Matches current_standings_season_id(),
  // which scopes the SQL side of the same standings.
  const season =
    (await SeasonQueryService.fetchActiveSeason()) ??
    (await SeasonQueryService.fetchPlayoffActiveSeason());

  if (!season) return [];
  return fetchCompletedPlayoffMatchesForSeason(season.id);
};

/**
 * Fetch all matches (newest first) with the columns needed for rankings calculations.
 *
 * Playoff games are included so the Standings streak column and the game stats
 * recomputed client-side describe the same games as the record and rating in
 * v_team_details. They carry no date, so the merged list is stamped with an
 * explicit order.
 *
 * The matches read does not depend on the season lookups, so the two start
 * together instead of one after the other.
 */
export const fetchRankingsData = async (): Promise<Match[]> => {
  const [regularMatches, playoffMatches] = await Promise.all([
    fetchRegularMatches(),
    fetchStandingsPlayoffMatches(),
  ]);

  if (playoffMatches.length === 0) return regularMatches;

  // The helper returns oldest first; reverse to keep this function's newest-first
  // contract. orderKey travels with each match, so streaks still resolve correctly.
  return buildOrderedMatchesForStreaks(regularMatches, playoffMatches).reverse();
};
