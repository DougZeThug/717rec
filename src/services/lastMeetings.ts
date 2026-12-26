import { supabase } from '@/integrations/supabase/client';
import type { LastMeeting } from '@/types/headToHead';
import { handleDatabaseError } from '@/utils/errorHandler';
import { leagueNightKey } from '@/utils/leagueNight';

interface MatchTeams {
  team1_id: string | null;
  team2_id: string | null;
}

const opponentOf = (row: MatchTeams, teamId: string) =>
  row.team1_id === teamId ? row.team2_id : row.team1_id;

/**
 * When a team last met each opponent, by opponent id.
 *
 * A playoff match has no played date: its `created_at` is the day its bracket
 * was made, and that is what `last_played_at` of the head-to-head view uses. So
 * a playoff meeting gives its season, and only a regular season match gives a
 * date. An opponent has no entry when we cannot know which meeting was last.
 * @throws {DatabaseError} When a read fails
 */
export const fetchLastMeetings = async (teamId: string): Promise<Map<string, LastMeeting>> => {
  const isTeams = `team1_id.eq.${teamId},team2_id.eq.${teamId}`;
  const [current, archived, playoffs] = await Promise.all([
    supabase
      .from('matches')
      .select('team1_id, team2_id, date, season_id')
      .or(isTeams)
      .eq('iscompleted', true)
      .not('date', 'is', null),
    supabase
      .from('matches_archive')
      .select('team1_id, team2_id, date, season_id')
      .or(isTeams)
      .eq('iscompleted', true)
      .not('date', 'is', null),
    supabase
      .from('playoff_matches')
      // Two foreign keys join playoff_matches to brackets, so the embed names one.
      .select(
        'team1_id, team2_id, brackets!playoff_matches_bracket_id_fkey(seasons(id, name, start_date))'
      )
      .or(isTeams)
      .not('winner_id', 'is', null)
      .not('loser_id', 'is', null),
  ]);
  for (const { error } of [current, archived, playoffs]) {
    if (error) handleDatabaseError(error, 'Failed to fetch last meetings');
  }

  const lastRegular = new Map<string, { date: string; seasonId: string | null }>();
  for (const row of [...(current.data ?? []), ...(archived.data ?? [])]) {
    const opponentId = opponentOf(row, teamId);
    if (!opponentId || !row.date) continue;
    const known = lastRegular.get(opponentId);
    if (!known || Date.parse(row.date) > Date.parse(known.date)) {
      lastRegular.set(opponentId, { date: row.date, seasonId: row.season_id });
    }
  }

  type Season = { id: string; name: string; start_date: string };
  /** The newest season with a playoff match. Null: a match has no season, so we cannot tell. */
  const lastPlayoffs = new Map<string, Season | null>();
  for (const row of playoffs.data ?? []) {
    const opponentId = opponentOf(row, teamId);
    if (!opponentId) continue;
    const season = row.brackets?.seasons ?? null;
    const known = lastPlayoffs.get(opponentId);
    if (known === undefined || (known && (!season || season.start_date > known.start_date))) {
      lastPlayoffs.set(opponentId, season);
    }
  }

  const meetings = new Map<string, LastMeeting>();
  for (const [opponentId, { date }] of lastRegular) meetings.set(opponentId, { date });
  for (const [opponentId, season] of lastPlayoffs) {
    const regular = lastRegular.get(opponentId);
    if (!season) {
      meetings.delete(opponentId);
    } else if (
      // The playoffs close a season, so they come after its regular matches.
      !regular ||
      regular.seasonId === season.id ||
      (leagueNightKey(regular.date) ?? '') < season.start_date
    ) {
      meetings.set(opponentId, { playoffSeason: season.name });
    }
  }
  return meetings;
};
