import { supabase } from '@/integrations/supabase/client';
import { handleDatabaseError } from '@/utils/errorHandler';
import type { TeamPlayoffBracket } from '@/utils/history/bracketLinks';
import { assertValidUuid } from '@/utils/validation';

interface PlayoffMatchBracketRow {
  bracket_id: string | null;
  brackets: { season_id: string | null; uses_brackets_manager: boolean | null } | null;
}

/**
 * Every playoff bracket a team played in, one entry per bracket, with its
 * season and whether the viewer can draw it. One read: the team's playoff
 * matches with their bracket. A team plays a few matches a season, so this
 * stays far under PostgREST's 1,000-row cap.
 */
export const fetchTeamPlayoffBrackets = async (teamId: string): Promise<TeamPlayoffBracket[]> => {
  assertValidUuid(teamId, 'teamId');

  const { data, error } = await supabase
    .from('playoff_matches')
    // Two foreign keys join playoff_matches to brackets, so the embed names one.
    .select(
      'bracket_id, brackets!playoff_matches_bracket_id_fkey(season_id, uses_brackets_manager)'
    )
    .or(`team1_id.eq.${teamId},team2_id.eq.${teamId}`);

  if (error) handleDatabaseError(error, 'Failed to fetch team playoff brackets');

  const byBracket = new Map<string, TeamPlayoffBracket>();
  for (const row of (data ?? []) as PlayoffMatchBracketRow[]) {
    const seasonId = row.brackets?.season_id;
    if (!row.bracket_id || !seasonId || byBracket.has(row.bracket_id)) continue;
    byBracket.set(row.bracket_id, {
      bracketId: row.bracket_id,
      seasonId,
      // Strictly false, as on the Playoffs page: a row with no flag is drawn.
      drawable: row.brackets?.uses_brackets_manager !== false,
    });
  }
  return [...byBracket.values()];
};
