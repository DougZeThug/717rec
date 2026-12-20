import { supabase } from '@/integrations/supabase/client';
import { handleDatabaseError } from '@/utils/errorHandler';

/**
 * Get the current active season ID
 * @returns null when no season is active or in playoffs (between seasons).
 * That is "no data", not an error.
 * @throws {DatabaseError} When database operations fail
 */
async function getCurrentSeasonId(): Promise<string | null> {
  const { data, error } = await supabase
    .from('seasons')
    .select('id')
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    handleDatabaseError(error, 'Failed to fetch current season');
  }

  if (data?.id) return data.id;

  // Playoffs window: partial archive clears is_active but the season is still playing.
  const { data: playoffSeason, error: playoffError } = await supabase
    .from('seasons')
    .select('id')
    .eq('playoffs_active', true)
    // An archived season can keep playoffs_active = true. It is not "current".
    .eq('is_archived', false)
    .maybeSingle();

  if (playoffError) {
    handleDatabaseError(playoffError, 'Failed to fetch playoffs-active season');
  }

  return playoffSeason?.id ?? null;
}

/**
 * Load previous rankings from the database for a specific season
 * Returns a map of team_id to rank_position
 * Returns empty object if no rankings exist (not an error condition)
 * @param seasonId - Optional season ID. If not provided, uses the current active season.
 * Between seasons there is none, so it returns an empty object: no data. This
 * used to throw NotFound, which logged an error on every Team and Standings
 * load all off-season.
 * @throws {DatabaseError} When database operations fail
 */
export async function loadRankingsFromDatabase(seasonId?: string): Promise<Record<string, number>> {
  // Use provided seasonId, or fall back to the current active season
  const resolvedSeasonId = seasonId ?? (await getCurrentSeasonId());
  if (!resolvedSeasonId) return {};

  // Fetch all ranking snapshots for this season
  const { data, error } = await supabase
    .from('ranking_snapshots')
    .select('team_id, rank_position')
    .eq('season_id', resolvedSeasonId);

  if (error) {
    handleDatabaseError(error, 'Failed to load rankings from database');
  }

  // Convert to map format
  const rankingsMap: Record<string, number> = {};
  data?.forEach((snapshot) => {
    rankingsMap[snapshot.team_id] = snapshot.rank_position;
  });

  return rankingsMap;
}
