import { supabase } from '@/integrations/supabase/client';
import {
  HeadToHeadRecord,
  HeadToHeadResponse,
  LastMeeting,
  OpponentHistory,
  PlayoffMatchInfo,
} from '@/types/headToHead';
import { handleDatabaseError } from '@/utils/errorHandler';
import { matchLog, warnLog } from '@/utils/logger';
import { withTiming } from '@/utils/performance';

import { fetchLastMeetings } from './lastMeetings';

type HistoryMatch = OpponentHistory['matches'][number];

/** Two teams with no decided match. */
const NO_RECORD = {
  opponent_name: '',
  matches_played: 0,
  wins: 0,
  losses: 0,
  game_wins: 0,
  game_losses: 0,
  win_pct: 0,
  last_met: null,
};

/**
 * Marks the playoff matches with their season and round, and puts them after
 * the regular season matches (which keep their newest-first order).
 * @throws {DatabaseError} When the read fails
 */
const addPlayoffInfo = async (matches: HistoryMatch[]): Promise<HistoryMatch[]> => {
  if (matches.length === 0) return matches;

  const { data, error } = await supabase
    .from('playoff_matches')
    // Two foreign keys join playoff_matches to brackets, so the embed names one.
    .select(
      'id, round, match_type, bracket_id, brackets!playoff_matches_bracket_id_fkey(wb_champion_id, seasons(id, name, start_date))'
    )
    .in(
      'id',
      matches.map((match) => match.id)
    );

  if (error) handleDatabaseError(error, 'Failed to fetch playoff rounds');

  const playoffRows = new Map((data ?? []).map((row) => [row.id, row]));
  const regular: HistoryMatch[] = [];
  const playoffs: Array<{ start: string; match: HistoryMatch; info: PlayoffMatchInfo }> = [];
  for (const match of matches) {
    const row = playoffRows.get(match.id);
    if (!row) {
      regular.push({ ...match, playoff: null });
      continue;
    }
    const season = row.brackets?.seasons;
    const info = {
      seasonId: season?.id ?? null,
      seasonName: season?.name ?? null,
      matchType: row.match_type,
      round: row.round,
      bracketId: row.bracket_id,
      championId: row.brackets?.wb_champion_id ?? null,
    };
    playoffs.push({ start: season?.start_date ?? '', match, info });
  }

  // Newest season first. In one bracket the last match first: two teams meet in
  // the finals after the losers side, and there after the winners side (A to Z).
  playoffs.sort(
    (a, b) =>
      b.start.localeCompare(a.start) ||
      a.info.matchType.localeCompare(b.info.matchType) ||
      b.info.round - a.info.round
  );
  return [...regular, ...playoffs.map(({ match, info }) => ({ ...match, playoff: info }))];
};

/** An extra: without it the records are still good, they only name no last meeting. */
const readLastMeetings = async (teamId: string): Promise<Map<string, LastMeeting>> => {
  try {
    return await fetchLastMeetings(teamId);
  } catch (error) {
    warnLog('Could not read when the teams last met:', error);
    return new Map();
  }
};

export const HeadToHeadService = {
  /**
   * Get all head-to-head records for a specific team
   * @throws {DatabaseError} When database operations fail
   */
  getTeamHeadToHead(teamId: string): Promise<HeadToHeadRecord[]> {
    matchLog('Fetching head-to-head records for team:', teamId);

    return withTiming(
      async () => {
        // Step 1: Get head-to-head records from database function
        const { data, error } = await supabase.rpc('get_head_to_head_records', {
          p_team_id: teamId,
        });

        if (error) {
          handleDatabaseError(error, 'Failed to fetch head-to-head records');
        }

        // Step 2: Get team names and logos for opponents
        const opponentIds = data?.map((record) => record.opponent_id) || [];

        // Skip team query if there are no opponents to look up (avoids .in('id', []) which 400s in PostgREST)
        if (opponentIds.length === 0) {
          return [];
        }

        const [{ data: teams, error: teamsError }, lastMeetings] = await Promise.all([
          supabase.from('teams').select('id, name, image_url').in('id', opponentIds),
          readLastMeetings(teamId),
        ]);

        if (teamsError) {
          handleDatabaseError(teamsError, 'Failed to fetch team information');
        }

        // Step 3: Create team mapping
        const teamMap = new Map(
          teams?.map((team) => [team.id, { name: team.name, image_url: team.image_url }]) || []
        );

        // Step 4: Transform data
        const result: HeadToHeadRecord[] =
          data?.map(({ last_played_at: _rowDate, ...record }: HeadToHeadResponse) => {
            const opponentInfo = teamMap.get(record.opponent_id);
            return {
              ...record,
              last_met: lastMeetings.get(record.opponent_id) ?? null,
              opponent_name: opponentInfo?.name || 'Unknown Team',
              opponent_image_url: opponentInfo?.image_url ?? undefined,
            };
          }) || [];

        return result;
      },
      matchLog,
      'Head-to-head records fetch'
    );
  },

  /**
   * Get detailed match history between two specific teams
   * Returns null if no matches exist between the teams (not an error condition)
   * @throws {DatabaseError} When database operations fail
   */
  getOpponentHistory(teamId: string, opponentId: string): Promise<OpponentHistory | null> {
    matchLog('Fetching opponent history:', teamId, 'vs', opponentId);

    return withTiming(
      async () => {
        // First get the head-to-head summary for this specific opponent
        const headToHeadRecords = await HeadToHeadService.getTeamHeadToHead(teamId);

        const summary = headToHeadRecords.find((record) => record.opponent_id === opponentId);

        // Use the new database function to get all match history
        const { data: matchHistory, error } = await supabase.rpc('get_opponent_match_history', {
          p_team_id: teamId,
          p_opponent_id: opponentId,
        });

        if (error) {
          handleDatabaseError(error, 'Failed to fetch opponent match history');
        }

        // Type generation now includes team1_id/team2_id/winner_id.
        let matches: HistoryMatch[] = matchHistory ?? [];
        // Returns null when no data exists yet (not an error) — caller renders an empty state.
        if (!summary && matches.length === 0) return null;
        try {
          matches = await addPlayoffInfo(matches);
        } catch (playoffError) {
          // The record itself is good. The list then shows no dates or rounds.
          warnLog('Could not read the playoff rounds of a match history:', playoffError);
        }

        return {
          matches,
          // The record counts decided matches only: teams that only tied have none.
          summary: summary ?? { ...NO_RECORD, team_id: teamId, opponent_id: opponentId },
        };
      },
      matchLog,
      'Opponent history fetch'
    );
  },
};
