import { useMutation, useQueryClient } from '@tanstack/react-query';

import { MATCH_RESULT_DRIFT_KEY } from '@/hooks/admin/useMatchResultDrift';
import { UNSAVED_LIVE_MATCHES_KEY } from '@/hooks/admin/useUnsavedLiveMatches';
import { invalidateMatchRelatedQueries } from '@/hooks/matches/utils/queryCacheUtils';
import { toast } from '@/hooks/useToast';
import { FinalizeService } from '@/services/liveScoring/FinalizeService';
import type { LiveMatchBundle } from '@/services/liveScoring/LiveMatchService';
import { BusinessLogicError } from '@/types/errors';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { isMatchCompleted } from '@/utils/matchStatus';

import { liveScoringKeys } from './liveScoringKeys';

/**
 * Writes/reverts the official match result via the idempotent RPCs, then
 * refreshes every match-related query (schedule, standings, team records).
 */
export function useFinalizeMatch(matchId: string) {
  const queryClient = useQueryClient();

  const refreshEverything = async () => {
    await invalidateMatchRelatedQueries(queryClient);
    await queryClient.invalidateQueries({ queryKey: liveScoringKeys.liveMatch(matchId) });
    // Saving or reversing a result is exactly what moves a match on and off the
    // dashboard's drift and unsaved-live cards, and invalidateMatchRelatedQueries
    // touches nothing under ['admin'], so both keys are named here. The unsaved
    // card holds its answer for a minute, so without this an admin who reopens a
    // match and goes back to the dashboard is not told it needs saving again.
    //
    // Both are prefixes: react-query matches by prefix, so the season-suffixed
    // keys are reached without knowing which season is active.
    await queryClient.invalidateQueries({ queryKey: MATCH_RESULT_DRIFT_KEY });
    await queryClient.invalidateQueries({ queryKey: UNSAVED_LIVE_MATCHES_KEY });
    // The corrections page lists live-scored matches with a "final" tag, and
    // saving or reopening flips it. Same prefix useAdminCorrections refreshes.
    await queryClient.invalidateQueries({ queryKey: ['admin', 'live-scored-matches'] });
  };

  const finalize = useMutation({
    mutationFn: () => FinalizeService.finalizeLiveMatch(matchId),
    onSuccess: async (result) => {
      if (result.applied) {
        toast({
          title: 'Match result saved',
          description: `Final: ${result.team1GameWins ?? '?'}–${result.team2GameWins ?? '?'}. Standings updated.`,
        });
      } else {
        // Someone else (or an admin) already resulted this match — not an error.
        toast({
          title: 'Match already finalized',
          description: 'The official result was already recorded.',
        });
      }
      await refreshEverything();
    },
    onError: async (error) => {
      // The save can land and only the answer be lost: a phone on gym wifi
      // drops the reply. Read the match back before calling it a failure, so
      // the admin sees the saved result instead of a Confirm button to press
      // again. The button stays busy until this answers.
      await refreshEverything();
      const bundle = queryClient.getQueryData<LiveMatchBundle>(liveScoringKeys.liveMatch(matchId));
      if (bundle && isMatchCompleted(bundle.match)) {
        toast({
          title: 'Match result saved',
          description: 'The connection dropped, but the result was saved. Standings updated.',
        });
        return;
      }
      toast({
        title: 'Could not finalize match',
        description: getUIErrorMessage(error),
        variant: 'destructive',
      });
    },
  });

  const reopen = useMutation({
    mutationFn: () => FinalizeService.reopenLiveMatch(matchId),
    onSuccess: async (reversed) => {
      // A reopened match starts its next save clean. Without this, a finalize
      // whose reply was lost (but whose result landed) would show its old
      // error under the Confirm button again.
      finalize.reset();
      toast({
        title: reversed ? 'Match reopened' : 'Nothing to reopen',
        description: reversed
          ? 'The official result and team records were reverted.'
          : 'This match has no recorded result.',
      });
      await refreshEverything();
    },
    onError: (error) => {
      toast({
        title: 'Could not reopen match',
        description: getUIErrorMessage(error),
        variant: 'destructive',
      });
    },
  });

  /**
   * B-19: after a correction, the rounds and the recorded result disagree until
   * someone reopens the match and saves it again. finalize_live_match refuses to
   * run on a match that still has a result, so that order is mandatory - and
   * doing it by hand, on another screen, is easy to half-finish.
   *
   * Composed here rather than by firing `reopen` and `finalize` in turn so the
   * admin gets one toast instead of two, and one cache refresh instead of two.
   */
  const reopenAndRefinalize = useMutation({
    mutationFn: async () => {
      // reopenLiveMatch returns false when there was nothing to reverse — the
      // match was already open. Keep that answer: the failure message below
      // claims the old result was reversed, and saying so when nothing moved
      // sends the admin looking for a standings change that never happened.
      const reversed = await FinalizeService.reopenLiveMatch(matchId);
      try {
        return await FinalizeService.finalizeLiveMatch(matchId);
      } catch (error) {
        // Either way the match is open with no result now. Say which, rather
        // than reporting a bare failure: the admin has work left, and needs to
        // know whether the league's records moved.
        throw new BusinessLogicError(
          reversed
            ? `The old result was reversed, but the new one could not be saved: ${getUIErrorMessage(
                error
              )} The match is open now — fix the games, then save the result again.`
            : `The match was already open, and the result could not be saved: ${getUIErrorMessage(
                error
              )} Nothing was reversed — fix the games, then save the result again.`
        );
      }
    },
    onSuccess: async (result) => {
      toast(
        result.applied
          ? {
              title: 'Result re-saved',
              description: `Final: ${result.team1GameWins ?? '?'}–${result.team2GameWins ?? '?'}. Standings updated.`,
            }
          : {
              title: 'Nothing was re-saved',
              description: 'The match already had a result when the save ran.',
              variant: 'destructive',
            }
      );
      await refreshEverything();
    },
    onError: async (error) => {
      toast({
        title: 'Could not re-save the result',
        description: getUIErrorMessage(error),
        variant: 'destructive',
      });
      await refreshEverything();
    },
  });

  return { finalize, reopen, reopenAndRefinalize };
}
