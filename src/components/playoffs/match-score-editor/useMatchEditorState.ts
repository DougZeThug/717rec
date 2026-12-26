import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { invalidateMatchRelatedQueries } from '@/hooks/matches/utils/queryCacheUtils';
import { useBracketsManagerMatch } from '@/hooks/playoffs/useBracketsManagerMatch';
import { useToast } from '@/hooks/useToast';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { bracketManagerService } from '@/services/brackets/manager';
import { errorLog, log } from '@/utils/logger';

type ScoreDraft = {
  key: string;
  opponent1Score: number;
  opponent2Score: number;
};

export interface ByeEligibility {
  canToggle: boolean;
  currentStatus: number;
  statusName: string;
  reason?: string;
}

interface UseMatchEditorStateOptions {
  matchId: number | null;
  /** The bracket the grid shows, so a save can refresh it. */
  bracketId: string | null;
  /** Whether the editor is showing. Typed scores only count as unsaved while it is. */
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export const useMatchEditorState = ({
  matchId,
  bracketId,
  isOpen,
  onClose,
  onSaved,
}: UseMatchEditorStateOptions) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: matchData, isLoading, error } = useBracketsManagerMatch(matchId);

  const [scoreDraft, setScoreDraft] = useState<ScoreDraft | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);
  const [byeEligible, setByeEligible] = useState<ByeEligibility | null>(null);

  // The teams are part of the key: a score typed for one pairing must not
  // survive an Edit teams change and be saved against different teams.
  const matchScoreKey = `${matchId ?? 'none'}:${matchData?.opponent1?.id ?? '-'}:${
    matchData?.opponent2?.id ?? '-'
  }:${matchData?.opponent1?.score ?? 0}:${matchData?.opponent2?.score ?? 0}`;
  const opponent1Score =
    scoreDraft?.key === matchScoreKey
      ? scoreDraft.opponent1Score
      : (matchData?.opponent1?.score ?? 0);
  const opponent2Score =
    scoreDraft?.key === matchScoreKey
      ? scoreDraft.opponent2Score
      : (matchData?.opponent2?.score ?? 0);

  const baseOpponent1Score = matchData?.opponent1?.score ?? 0;
  const baseOpponent2Score = matchData?.opponent2?.score ?? 0;

  // A typed score that differs from the stored one. Closing throws it away, so
  // a tap outside, Escape or Cancel asks first (Doug, 2026-11-10).
  const isDirty =
    isOpen &&
    scoreDraft?.key === matchScoreKey &&
    (scoreDraft.opponent1Score !== baseOpponent1Score ||
      scoreDraft.opponent2Score !== baseOpponent2Score);

  const { confirmDiscard } = useUnsavedChangesGuard(
    isDirty,
    'This match has a score that is not saved. Close and lose it?'
  );

  // Covers Cancel, Escape and a tap on the backdrop in one place. The draft is
  // cleared on the way out: the editor stays mounted, so without this the
  // same match would reopen showing the scores that were thrown away. Save
  // closes through the raw onClose and never asks.
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) return;
    if (!confirmDiscard()) return;
    setScoreDraft(null);
    onClose();
  };

  const setOpponent1Score = (score: number) => {
    setScoreDraft((prev) => {
      const current = prev && prev.key === matchScoreKey ? prev.opponent2Score : baseOpponent2Score;
      return { key: matchScoreKey, opponent1Score: score, opponent2Score: current };
    });
  };

  const setOpponent2Score = (score: number) => {
    setScoreDraft((prev) => {
      const current = prev && prev.key === matchScoreKey ? prev.opponent1Score : baseOpponent1Score;
      return { key: matchScoreKey, opponent1Score: current, opponent2Score: score };
    });
  };

  // Check BYE eligibility when match loads
  useEffect(() => {
    // A newer run supersedes this one. Without the flag, whichever check
    // resolves last wins, so a slow older check could overwrite fresh state.
    let cancelled = false;

    const checkByeEligibility = async () => {
      if (!matchData || !matchId) return;

      try {
        const result = await bracketManagerService.checkByeEligibility(matchId);
        if (cancelled) return;

        setByeEligible({
          canToggle: result.ok,
          currentStatus: result.meta?.status || 0,
          statusName: result.meta?.currentStatusName || 'Unknown',
          reason: result.reason,
        });
      } catch (err) {
        if (cancelled) return;
        errorLog('Error checking BYE eligibility:', err);
      }
    };

    checkByeEligibility();

    return () => {
      cancelled = true;
    };
  }, [matchData, matchId]);

  // The bracket grid renders ['bracket-data', bracketId]. While it is open it
  // does not refetch on its own, so it stays stale after a save unless this
  // invalidates it.
  // Realtime usually refreshes it too, but not while realtime is down.
  // This season's playoff results also feed the live Power Score and the team
  // pages, so the match-related screens refresh too.
  const invalidateQueries = async () => {
    await Promise.all([
      invalidateMatchRelatedQueries(queryClient),
      // Whole root: the winner moves into the next match, whose editor is cached too.
      queryClient.invalidateQueries({ queryKey: ['brackets-manager-match'] }),
      queryClient.invalidateQueries({ queryKey: ['brackets'] }),
      ...(bracketId
        ? [
            queryClient.invalidateQueries({ queryKey: ['bracket-info', bracketId] }),
            queryClient.invalidateQueries({ queryKey: ['bracket-data', bracketId] }),
          ]
        : []),
    ]);
  };

  const handleSave = async () => {
    if (!matchId || !matchData) return;

    try {
      setIsSaving(true);

      const isBye = !matchData.opponent1 || !matchData.opponent2;

      // Reject ties BEFORE any write (unlock/status mutation happens inside
      // updateMatch). Playoff matches must have a decisive winner; a tie
      // would otherwise flow through as a loss/loss update and be rejected
      // by brackets-manager after the pre-update unlock already mutated
      // match status. See PR-06.
      if (!isBye && opponent1Score === opponent2Score) {
        toast({
          title: 'Check the score',
          description: 'Playoff matches cannot end tied. Please enter a decisive score.',
          variant: 'destructive',
        });
        setIsSaving(false);
        return;
      }

      log('Saving brackets-manager match', {
        matchId,
        opponent1Score,
        opponent2Score,
        isBye,
        hasOpponent1: Boolean(matchData.opponent1),
        hasOpponent2: Boolean(matchData.opponent2),
      });

      if (isBye) {
        // One-sided match: explicit admin action (legacy brackets only — new
        // brackets resolve BYEs automatically inside brackets-manager).
        const winnerScore = matchData.opponent1 ? opponent1Score : opponent2Score;
        await bracketManagerService.adminCompleteByeMatch(matchId, winnerScore);
      } else {
        const scores: {
          opponent1: { score: number; result?: 'win' | 'loss' };
          opponent2: { score: number; result?: 'win' | 'loss' };
        } = {
          opponent1: {
            score: opponent1Score,
            result: opponent1Score > opponent2Score ? ('win' as const) : ('loss' as const),
          },
          opponent2: {
            score: opponent2Score,
            result: opponent2Score > opponent1Score ? ('win' as const) : ('loss' as const),
          },
        };

        await bracketManagerService.updateMatch({ matchId, scores });
      }

      await invalidateQueries();

      toast({
        title: 'Match updated',
        description: 'Match score saved successfully with auto-progression',
      });

      onSaved?.();
      onClose();
    } catch (err) {
      errorLog('Error updating match:', err);
      toast({
        title: "Couldn't update match",
        description: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleByeStatus = async (clearDownstream = false) => {
    if (!matchId || !byeEligible) return;

    try {
      setIsTogglingStatus(true);

      // Mirrors ByeStatusControl's buttons: Ready (2) and Running (3) revert,
      // Completed (4) reopens, everything else unlocks to Ready.
      const makeReady = ![2, 3, 4].includes(byeEligible.currentStatus);

      const result = await bracketManagerService.adminToggleByeReady(
        matchId,
        makeReady,
        clearDownstream
      );

      toast({
        title: 'Status updated',
        description: result.message,
      });

      await invalidateQueries();

      onSaved?.();

      setByeEligible((prev) =>
        prev ? { ...prev, currentStatus: result.status, statusName: result.statusName } : prev
      );
    } catch (err) {
      errorLog('Error toggling BYE status:', err);
      toast({
        title: "Couldn't change the BYE status",
        description: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsTogglingStatus(false);
    }
  };

  return {
    matchData,
    isLoading,
    error,
    opponent1Score,
    setOpponent1Score,
    opponent2Score,
    setOpponent2Score,
    isSaving,
    isTogglingStatus,
    byeEligible,
    isDirty,
    handleOpenChange,
    handleSave,
    handleToggleByeStatus,
  };
};
