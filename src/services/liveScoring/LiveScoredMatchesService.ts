import { supabase } from '@/integrations/supabase/client';
import { handleDatabaseError } from '@/utils/errorHandler';
import { type LiveProgress, readLiveProgress } from '@/utils/liveScoring/liveProgress';

export const LiveScoredMatchesService = {
  /**
   * Returns the subset of the given match IDs that have at least one row in the
   * `games` table (i.e. were scored via live scoring, not the traditional admin
   * mass-entry flow). Used to gate the "View match recap" CTA on the schedule.
   */
  fetchLiveScoredMatchIds: async (matchIds: string[]): Promise<Set<string>> => {
    if (matchIds.length === 0) return new Set<string>();

    const { data, error } = await supabase
      .from('games')
      .select('match_id')
      .in('match_id', matchIds);

    if (error) handleDatabaseError(error, 'Failed to fetch live-scored match ids');

    const ids = new Set<string>();
    for (const row of data ?? []) {
      if (row.match_id) ids.add(row.match_id);
    }
    return ids;
  },

  /**
   * How far live scoring is with each of these matches. A match nobody started
   * has no entry. A match has at most three games, so a season's open matches
   * stay under PostgREST's 1,000-row cap.
   */
  fetchLiveProgress: async (matchIds: string[]): Promise<Map<string, LiveProgress>> => {
    if (matchIds.length === 0) return new Map();

    const { data, error } = await supabase
      .from('games')
      .select('match_id, status, winner_team_id')
      .in('match_id', matchIds);

    if (error) handleDatabaseError(error, 'Failed to fetch live match progress');
    return readLiveProgress(data ?? []);
  },
};
