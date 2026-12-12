import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { invalidateMatchRelatedQueries } from '@/hooks/matches/utils/queryCacheUtils';
import { useToast } from '@/hooks/useToast';
import type { MatchNonResultUpdate } from '@/services/matches/MatchWriteService';
import {
  reopenMatchResult,
  resubmitMatchResult,
  updateMatch,
} from '@/services/matches/MatchWriteService';
import { Match, Team } from '@/types';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { errorLog } from '@/utils/logger';
import { isMatchCompleted } from '@/utils/matchStatus';

// Game wins a given team earned in a match (0 if unknown).
const gameWinsFor = (match: Match, teamId: string | undefined): number =>
  teamId === match.team1Id ? match.team1_game_wins || 0 : match.team2_game_wins || 0;

// Game wins to keep when an edit says nothing about them: the stored winner's
// count follows the winner and the stored loser's follows the loser, placed on
// the slots the edit gives each team. A match with no stored winner and loser
// has no roles to follow, so each slot keeps its own count.
const carriedGameWins = (
  stored: Match,
  edit: Omit<Match, 'id'>
): { team1: number | undefined; team2: number | undefined } => {
  if (!stored.winnerId || !stored.loserId || !edit.winnerId) {
    return { team1: stored.team1_game_wins, team2: stored.team2_game_wins };
  }
  // Kept as stored, so a legacy match with no counts still reads as unchanged.
  const storedWinsOf = (teamId: string): number | undefined =>
    teamId === stored.team1Id ? stored.team1_game_wins : stored.team2_game_wins;
  const winnerWins = storedWinsOf(stored.winnerId);
  const loserWins = storedWinsOf(stored.loserId);
  const team1IsWinner = edit.team1Id === edit.winnerId;
  return {
    team1: team1IsWinner ? winnerWins : loserWins,
    team2: team1IsWinner ? loserWins : winnerWins,
  };
};

// Build the app-format Match from the DB update response.
const toUpdatedMatch = (
  editingMatch: Match,
  data: Awaited<ReturnType<typeof updateMatch>>
): Match => ({
  ...editingMatch,
  id: data.id,
  team1Id: data.team1_id ?? editingMatch.team1Id,
  team2Id: data.team2_id ?? editingMatch.team2Id,
  date: data.date ?? undefined,
  location: data.location ?? undefined,
  iscompleted: data.iscompleted ?? undefined,
  team1Score: data.team1_score ?? undefined,
  team2Score: data.team2_score ?? undefined,
  winnerId: data.winner_id ?? undefined,
  loserId: data.loser_id ?? undefined,
  team1_game_wins: data.team1_game_wins ?? undefined,
  team2_game_wins: data.team2_game_wins ?? undefined,
  round_number: data.round_number,
  position: data.position ?? undefined,
  bracket_id: data.bracket_id ?? undefined,
  match_type: data.match_type ?? undefined,
  next_match_id: data.next_match_id ?? undefined,
  next_loser_match_id: data.next_loser_match_id ?? undefined,
  best_of: data.best_of ?? undefined,
  created_at: data.created_at ?? undefined,
  // status field not on matches table
});

// Reconcile team season stats after a match edit. Returns false only on an
// unrecovered partial failure (match saved but team records did not), which
// signals the caller to abort the success path.
const applyStatChanges = async (
  prevMatch: Match,
  nextMatch: Match,
  _teams: Team[],
  flags: {
    wasCompleted: boolean;
    isNowCompleted: boolean;
    winnerChanged: boolean;
    loserChanged: boolean;
    gameWinsChanged: boolean;
  }
): Promise<boolean> => {
  // Case 1: Match was completed and is now marked incomplete — clear the
  // complete result through the atomic reopen/reversal RPC rather than the
  // generic updater.
  if (flags.wasCompleted && !flags.isNowCompleted) {
    if (prevMatch.winnerId && prevMatch.loserId) {
      await reopenMatchResult(prevMatch.id);
    }
    return true;
  }

  // Case 2: Match is (still or newly) completed and stats need updating
  const needsUpdate =
    !flags.wasCompleted || flags.winnerChanged || flags.loserChanged || flags.gameWinsChanged;
  if (!(flags.isNowCompleted && needsUpdate && nextMatch.winnerId && nextMatch.loserId)) {
    return true;
  }

  // Atomic: reverse prior + write new + apply counters in one transaction.
  await resubmitMatchResult(
    nextMatch.id,
    nextMatch.winnerId,
    nextMatch.loserId,
    gameWinsFor(nextMatch, nextMatch.winnerId),
    gameWinsFor(nextMatch, nextMatch.loserId)
  );
  return true;
};

interface UseMatchUpdateProps {
  matches: Match[];
  setMatches: (matches: Match[]) => void;
  editingMatch: Match | undefined;
}

export const useMatchUpdate = ({ matches, setMatches, editingMatch }: UseMatchUpdateProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isUpdating, setIsUpdating] = useState(false);
  const isUpdatingRef = useRef(false);

  const handleUpdateMatch = async (matchData: Omit<Match, 'id'>, teams: Team[]) => {
    if (!editingMatch || isUpdatingRef.current) return false;

    // No writer below can complete a match without a winner: the result path is
    // an atomic RPC gated on a winner and a loser, and the plain update excludes
    // iscompleted by type. Such a payload used to save the non-result fields and
    // report success while the completion went nowhere. The edit form rejects it
    // with a field error; refuse it here too, so another caller cannot reopen
    // the silent path.
    if (matchData.iscompleted && !(matchData.winnerId && matchData.loserId)) {
      errorLog('Refusing a completed match with no winner', {
        matchId: editingMatch.id,
      });
      toast({
        title: 'Cannot complete this match',
        description: 'A completed match needs a winner. Record a decisive score first.',
        variant: 'destructive',
      });
      return false;
    }

    isUpdatingRef.current = true;
    setIsUpdating(true);
    // Snapshot for rollback if the atomic RPC in applyStatChanges fails after
    // we've already applied the optimistic local state.
    const previousMatches = matches;
    let didUpdateMatches = false;
    try {
      // Check if the winner/loser has changed
      const winnerChanged = editingMatch.winnerId !== matchData.winnerId;
      const wasCompleted = isMatchCompleted(editingMatch);
      const isNowCompleted = isMatchCompleted(matchData);

      // The edit form has no game-wins control, so its payload leaves these
      // keys out. A missing value means "unchanged", not "0": reading it as 0
      // sent the stored result to the RPC as 0-0 and wiped it. Unchanged means
      // by role: the winner keeps the winner's game wins, so a flipped winner
      // never ends up with fewer game wins than the loser.
      const carried = carriedGameWins(editingMatch, matchData);
      const team1GameWins = matchData.team1_game_wins ?? carried.team1;
      const team2GameWins = matchData.team2_game_wins ?? carried.team2;
      const gameWinsChanged =
        editingMatch.team1_game_wins !== team1GameWins ||
        editingMatch.team2_game_wins !== team2GameWins;

      // For result-carrying edits (completed with winner/loser) the atomic
      // resubmit_match_result RPC writes match fields AND team counters in one
      // transaction, so we skip the plain match UPDATE and only touch
      // non-result fields (date/location/teams) up front.
      const isResultEdit =
        Boolean(matchData.iscompleted) && Boolean(matchData.winnerId) && Boolean(matchData.loserId);

      // A caller that says nothing about the location is not asking for it to
      // be cleared. Auto Schedule and Batch Match Creation write a court onto
      // every match they make, and the edit form has no court control at all —
      // so sending '' for it turned every edit, even one that only moved the
      // date, into a court wipe. The key is left out rather than sent empty.
      const updatePayload: MatchNonResultUpdate = {
        team1_id: matchData.team1Id,
        team2_id: matchData.team2Id,
        date: matchData.date,
        ...(matchData.location === undefined ? {} : { location: matchData.location }),
      };

      // Update only the match's non-result fields. Result fields are changed
      // exclusively by the atomic RPCs below.
      const data = await updateMatch(editingMatch.id, updatePayload);

      // Transform the returned match to our app's format
      const updatedMatch = toUpdatedMatch(editingMatch, data);
      // If this is a result edit, restore the intended in-memory match state
      // so applyStatChanges can pass the correct winner/loser/scores.
      if (isResultEdit) {
        updatedMatch.iscompleted = true;
        updatedMatch.winnerId = matchData.winnerId;
        updatedMatch.loserId = matchData.loserId;
        updatedMatch.team1Score = matchData.team1Score;
        updatedMatch.team2Score = matchData.team2Score;
        updatedMatch.team1_game_wins = team1GameWins;
        updatedMatch.team2_game_wins = team2GameWins;
      }
      if (!isNowCompleted) {
        updatedMatch.iscompleted = false;
        updatedMatch.winnerId = undefined;
        updatedMatch.loserId = undefined;
        updatedMatch.team1Score = undefined;
        updatedMatch.team2Score = undefined;
        updatedMatch.team1_game_wins = undefined;
        updatedMatch.team2_game_wins = undefined;
      }

      // Update the matches state
      const updatedMatches = matches.map((match) =>
        match.id === updatedMatch.id ? { ...match, ...updatedMatch } : match
      );
      setMatches(updatedMatches);
      didUpdateMatches = true;

      // The edit target is left alone. Cleared here, before the result write
      // below, it turned a form left open by a failed write into "Create New
      // Match" with the edited teams filled in, one press from a duplicate
      // match, and a form closing after a good write showed the same while it
      // faded out. Kept, a failed save can simply be pressed again.
      // useMatchManagement closes the form on success, and the next edit sets
      // its own target.

      const loserChanged = editingMatch.loserId !== matchData.loserId;

      const statsOk = await applyStatChanges(editingMatch, updatedMatch, teams, {
        wasCompleted,
        isNowCompleted,
        winnerChanged,
        loserChanged,
        gameWinsChanged,
      });
      if (!statsOk) return false;

      toast({
        title: 'Match updated',
        description: 'Match details have been successfully updated.',
      });

      // Invalidate relevant queries to refresh data across the app
      // skipcq: JS-0098 -- `void` marks the promise as deliberately not awaited.
      void invalidateMatchRelatedQueries(queryClient);

      return true;
    } catch (error) {
      // Roll back the optimistic setMatches() above so the UI doesn't show a
      // reopened/updated match while the DB still holds the original result.
      if (didUpdateMatches) {
        setMatches(previousMatches);
      }
      // skipcq: JS-0098 -- `void` marks the promise as deliberately not awaited.
      void invalidateMatchRelatedQueries(queryClient);
      errorLog('Error updating match:', error);
      toast({
        title: "Couldn't update match",
        description: getUIErrorMessage(error, 'Failed to update match'),
        variant: 'destructive',
      });
      return false;
    } finally {
      isUpdatingRef.current = false;
      setIsUpdating(false);
    }
  };

  return {
    handleUpdateMatch,
    isUpdating,
  };
};
