import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { BusinessLogicError } from '@/types/errors';
import { throwEdgeFunctionError } from '@/utils/edgeFunctionError';
import { ensureFound, handleDatabaseError } from '@/utils/errorHandler';

import { asMetadataObject, TIE_CONFIRMED_AT, TIE_CONFIRMED_BY } from './tieMetadata';

/**
 * Service layer for match write operations
 * Abstracts Supabase mutations from presentation components
 */

export interface MatchCreateData {
  team1_id: string | null;
  team2_id: string | null;
  date: string;
  location: string;
  iscompleted: boolean;
  round_number: number;
  team1_score: number;
  team2_score: number;
  team1_game_wins: number;
  team2_game_wins: number;
  season_id: string | null;
}

export type MatchNonResultUpdate = Partial<
  Pick<
    Database['public']['Tables']['matches']['Update'],
    'date' | 'location' | 'team1_id' | 'team2_id' | 'round_number' | 'metadata'
  >
>;

/**
 * Fetch the active season ID
 * @throws {DatabaseError} When database operations fail
 * @throws {NotFoundError} When no active season exists
 */
export const fetchActiveSeason = async (): Promise<string> => {
  const { data, error } = await supabase
    .from('seasons')
    .select('id')
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    handleDatabaseError(error, 'Failed to fetch active season');
  }

  return ensureFound(data?.id, 'Active season');
};

/**
 * Batch create multiple matches
 * @throws {DatabaseError} When database operations fail
 */
export const batchCreateMatches = async (matches: MatchCreateData[]) => {
  const { data, error } = await supabase.from('matches').insert(matches).select();

  if (error) {
    handleDatabaseError(error, 'Failed to batch create matches');
  }

  return data;
};

/**
 * Input for creating a single match (active season is fetched internally)
 */
export interface MatchInsertInput {
  team1Id: string | null | undefined;
  team2Id: string | null | undefined;
  date: string;
  location: string;
  team1_game_wins: number;
  team2_game_wins: number;
}

/**
 * Create a single match, fetching the active season internally.
 * @throws {DatabaseError} When database operations fail
 * @throws {BusinessLogicError} When no active season exists
 */
export const createMatch = async (insertInput: MatchInsertInput) => {
  const { data: activeSeason, error: seasonError } = await supabase
    .from('seasons')
    .select('id')
    .eq('is_active', true)
    .maybeSingle();

  if (seasonError) {
    handleDatabaseError(seasonError, 'Failed to fetch active season');
  }

  if (!activeSeason) {
    throw new BusinessLogicError('No active season found. Cannot create match.');
  }

  const { data, error } = await supabase
    .from('matches')
    .insert({
      team1_id: insertInput.team1Id,
      team2_id: insertInput.team2Id,
      date: insertInput.date,
      location: insertInput.location,
      // Written explicitly, as the batch path does: the columns have no default,
      // and a NULL iscompleted keeps the match out of v_pending_matches.
      iscompleted: false,
      team1_score: 0,
      team2_score: 0,
      team1_game_wins: insertInput.team1_game_wins,
      team2_game_wins: insertInput.team2_game_wins,
      round_number: 0,
      season_id: activeSeason.id,
    })
    .select()
    .single();

  if (error) handleDatabaseError(error, 'Failed to create match');
  return data;
};

/**
 * Update a match and return the updated single record
 * @throws {DatabaseError} When database operations fail
 */
export const updateMatch = async (matchId: string, updatePayload: MatchNonResultUpdate) => {
  const { data, error } = await supabase
    .from('matches')
    .update(updatePayload)
    .eq('id', matchId)
    .select()
    .single();

  if (error) handleDatabaseError(error, 'Failed to update match');
  return data;
};

/**
 * Atomically delete a match and reverse its stats in a single transaction.
 * Uses the delete_match_with_stats_reversal Postgres function so a stats
 * failure rolls back the delete, preventing orphaned wins/losses.
 * @throws {DatabaseError} When the RPC call fails
 */
export const deleteMatchWithStatsReversal = async (matchId: string): Promise<void> => {
  const { error } = await supabase.rpc('delete_match_with_stats_reversal', {
    p_match_id: matchId,
  });
  if (error) {
    handleDatabaseError(error, 'Failed to delete match');
  }
};

// ---------------------------------------------------------------------------
// Functions added for Batch 11 refactor — moved from useAutoScheduleSave
// ---------------------------------------------------------------------------

/**
 * Fetch the active season ID, returning undefined if no active season exists.
 * Does NOT throw if no active season found — only throws on database error.
 * Exact query (maybeSingle) copied from useAutoScheduleSave.ts
 * @throws {DatabaseError} When database operations fail
 */
export const fetchActiveSeasonIdOptional = async (): Promise<string | undefined> => {
  const { data, error } = await supabase
    .from('seasons')
    .select('id')
    .eq('is_active', true)
    .maybeSingle();

  if (error) handleDatabaseError(error, 'Failed to fetch active season');
  return data?.id;
};

/**
 * Insert auto-scheduled matches (includes metadata field) and return inserted rows.
 * Exact insert copied from useAutoScheduleSave.ts
 * @throws {DatabaseError} When database operations fail
 */
export const saveAutoScheduleMatches = async (
  matches: Database['public']['Tables']['matches']['Insert'][]
) => {
  const { data, error } = await supabase.from('matches').insert(matches).select();
  if (error) handleDatabaseError(error, 'Failed to save auto-schedule matches');
  return data;
};

/**
 * Create a score submission
 * @throws raw Supabase error on failure
 */
export interface ScoreSubmissionInsertData {
  /** The same on every retry of one report, so the server keeps one copy. */
  request_id: string;
  match_id: string;
  submitter_name: string;
  submitter_team: string | null;
  message: string;
}

/** Invoke the submit-score-report edge function; throws on any error, returns true on success. */
export const createScoreSubmission = async (data: ScoreSubmissionInsertData) => {
  // The id goes in the address: an older live function ignores it there, but
  // refuses a body field it does not know.
  const { data: result, error } = await supabase.functions.invoke(
    `submit-score-report?request_id=${data.request_id}`,
    {
      body: {
        match_id: data.match_id,
        submitter_name: data.submitter_name,
        submitter_team: data.submitter_team,
        message: data.message,
      },
    }
  );
  if (error) await throwEdgeFunctionError(error, 'Failed to create score submission');
  if (result && typeof result === 'object' && 'error' in result) {
    // A 2xx carrying an error field: the function's own wording, so keep it.
    throw new BusinessLogicError(
      (result as { error: string }).error || 'Failed to create score submission'
    );
  }
  return true;
};

/**
 * Update score submission status (approve or reject).
 * Fetches current user ID internally.
 * @throws {DatabaseError} When database operations fail
 * @throws {BusinessLogicError} When no row was updated
 */
export const updateScoreSubmissionStatus = async (
  submissionId: string,
  status: 'approved' | 'rejected'
) => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // A bare UPDATE that matches no row still returns no error, so the row is
  // selected back. A submission that was cascade-deleted with its match, or one
  // that RLS now hides, would otherwise look like a successful review.
  const { data: updated, error } = await supabase
    .from('score_submissions')
    .update({
      status,
      reviewed_by: user?.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', submissionId)
    .select('id')
    .maybeSingle();

  if (error) handleDatabaseError(error, 'Failed to update score submission status');

  if (!updated) {
    throw new BusinessLogicError(
      'The submission could not be updated. It may have been removed, or your admin access may have changed. Refresh and try again.'
    );
  }
};

/**
 * Atomically reopen a completed match result and reverse any applied stats.
 * Clears winner/loser, completion, and match score fields in the database.
 */
export const reopenMatchResult = async (matchId: string): Promise<boolean> => {
  const { data, error } = await supabase.rpc('reopen_live_match', {
    p_match_id: matchId,
  });

  if (error) handleDatabaseError(error, 'Failed to reopen match result');
  return data ?? false;
};

/**
 * Atomically approve a match result and update team stats in a single transaction.
 * Idempotent: if already approved, returns false without double-counting.
 */
export const approveMatchResult = async (
  matchId: string,
  winnerId: string,
  loserId: string,
  winnerGameWins: number,
  loserGameWins: number
): Promise<boolean> => {
  const { data, error } = await supabase.rpc('approve_match_result', {
    p_match_id: matchId,
    p_winner_id: winnerId,
    p_loser_id: loserId,
    p_winner_game_wins: winnerGameWins,
    p_loser_game_wins: loserGameWins,
  });

  if (error) handleDatabaseError(error, 'Failed to approve match result');
  return data ?? false;
};

/**
 * Record that an admin confirmed a completed match really was a tie.
 *
 * Such a match already has no winner, so there is no result to write and
 * `mark_match_as_tie` would no-op. This stamps the match's metadata instead,
 * which is what removes it from the unresolved queue. Existing metadata keys
 * are merged, not replaced.
 * @throws {DatabaseError} When the read or the write fails
 * @throws {BusinessLogicError} When the match has since been given a winner
 */
export const confirmMatchTie = async (matchId: string): Promise<void> => {
  // Neither read needs the other, so they run at the same time.
  const [
    {
      data: { user },
    },
    { data: current, error: readError },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('matches').select('metadata').eq('id', matchId).single(),
  ]);

  if (readError) handleDatabaseError(readError, 'Failed to load match metadata');

  // Typed as MatchNonResultUpdate so this write still cannot reach a result
  // column, the same guarantee updateMatch gave.
  const metadataUpdate: MatchNonResultUpdate = {
    metadata: {
      ...asMetadataObject(current?.metadata),
      [TIE_CONFIRMED_AT]: new Date().toISOString(),
      [TIE_CONFIRMED_BY]: user?.id ?? null,
    },
  };

  // One guarded statement rather than the generic updateMatch. approve_match_result
  // can decide this match between the read above and this write, and that RPC is
  // itself gated on `winner_id IS NULL`; matching the predicate here makes the two
  // mutually exclusive at the row level. Without it both "succeeded", and the league
  // ended up counting a decisive win that the admin had been told was a tie.
  //
  // maybeSingle(), not single(): single() reports "no rows" as a PGRST116 *error*,
  // indistinguishable from a real database failure, so a lost race would surface as
  // "something went wrong" instead of what actually happened. Selecting the row back
  // also means a write blocked by RLS raises rather than silently succeeding.
  //
  // Known limit: the metadata read-modify-write above can still lose a concurrent
  // *metadata* write. Closing that needs `metadata || jsonb_build_object(...)`,
  // which PostgREST cannot express in an update payload, so it belongs in SQL.
  const { data: stamped, error: writeError } = await supabase
    .from('matches')
    .update(metadataUpdate)
    .eq('id', matchId)
    .is('winner_id', null)
    // Only a completed match can be a confirmed tie. If someone reopened it
    // after this list loaded, a stamp here would sit on an open match: live
    // scoring then refuses to save its result (20261220221000) and nothing in
    // the app clears the stamp.
    .eq('iscompleted', true)
    .select('id')
    .maybeSingle();

  if (writeError) handleDatabaseError(writeError, 'Failed to confirm the tie');

  if (!stamped) {
    throw new BusinessLogicError(
      'This match already has a winner or was reopened, so it was not recorded as a tie. Refresh the list to see where it stands now.'
    );
  }
};

/**
 * Atomically submit or edit a match result in a single transaction.
 * Reverses any prior result's team counters, writes the new scores/winner,
 * applies new counters, and refreshes season stats. Admin-only.
 *
 * Idempotent: submitting the exact same result twice returns
 * `{ applied: false }` without touching counters.
 */
export interface ResubmitMatchResultOutcome {
  applied: boolean;
  reversed_previous: boolean;
  previous_winner_id: string | null;
}

/** Call the resubmit_match_result RPC and normalize its JSON reply into a complete outcome. */
export const resubmitMatchResult = async (
  matchId: string,
  winnerId: string,
  loserId: string,
  winnerGameWins: number,
  loserGameWins: number
): Promise<ResubmitMatchResultOutcome> => {
  const { data, error } = await supabase.rpc('resubmit_match_result', {
    p_match_id: matchId,
    p_winner_id: winnerId,
    p_loser_id: loserId,
    p_winner_game_wins: winnerGameWins,
    p_loser_game_wins: loserGameWins,
  });

  if (error) handleDatabaseError(error, 'Failed to submit match result');
  const result = (data ?? {}) as Partial<ResubmitMatchResultOutcome>;
  return {
    applied: result.applied ?? false,
    reversed_previous: result.reversed_previous ?? false,
    previous_winner_id: result.previous_winner_id ?? null,
  };
};
