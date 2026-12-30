import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/services/shared/pagination';
import { handleDatabaseError } from '@/utils/errorHandler';
import { type LiveProgress, readLiveProgress } from '@/utils/liveScoring/liveProgress';
import type { MatchToReport } from '@/utils/liveScoring/reportGate';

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
   * has no entry.
   */
  fetchLiveProgress: async (matchIds: string[]): Promise<Map<string, LiveProgress>> => {
    if (matchIds.length === 0) return new Map();

    const games = await fetchAllPages(
      (from, to) =>
        supabase
          .from('games')
          .select('match_id, status, winner_team_id, matches(team1_id, team2_id)')
          .in('match_id', matchIds)
          .order('id', { ascending: true })
          .range(from, to),
      'Failed to fetch live match progress'
    );
    return readLiveProgress(games);
  },

  /**
   * What the league holds now for one match that is about to be reported: its
   * row, or null when it left the schedule, and its live scoring.
   *
   * No `status` here: `matches` has no such column yet, and one unknown column
   * makes the whole read fail. `readReportBlock` already stops a postponed or a
   * canceled match, so the day the column exists, add it to this select.
   */
  fetchMatchToReport: async (matchId: string): Promise<MatchToReport> => {
    const [{ data, error }, progress] = await Promise.all([
      supabase
        .from('matches')
        .select('team1_id, team2_id, iscompleted, date')
        .eq('id', matchId)
        .maybeSingle(),
      LiveScoredMatchesService.fetchLiveProgress([matchId]),
    ]);
    if (error) handleDatabaseError(error, 'Failed to check the match');
    return { match: data, isDecided: progress.get(matchId)?.isDecided ?? false };
  },
};
