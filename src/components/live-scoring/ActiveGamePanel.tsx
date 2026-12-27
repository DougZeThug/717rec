import React, { useState } from 'react';

import type { useGameFlow } from '@/hooks/live-scoring/useGameFlow';
import type { LiveGameDerived } from '@/hooks/live-scoring/useLiveMatch';
import {
  usePausedRoundCount,
  useUnsettledRoundCount,
} from '@/hooks/live-scoring/usePausedRoundCount';
import type { useRoundMutations } from '@/hooks/live-scoring/useRoundMutations';
import { useRoundSavedSound } from '@/hooks/live-scoring/useRoundSavedSound';
import { useBeforeUnloadWarning } from '@/hooks/useBeforeUnloadWarning';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { toast } from '@/hooks/useToast';
import { DuplicateRoundError } from '@/types/errors';

import { GameScoreboard } from './GameScoreboard';
import { GameWonBanner } from './GameWonBanner';
import { LiveScoringControls } from './LiveScoringControls';
import { RoundLog } from './RoundLog';
import type { SavedRound } from './RoundSavedNotice';
import { RoundSavedNotice } from './RoundSavedNotice';
import type { RoundSaveOutcome, RoundSubmission } from './RoundScoreInput';
import { RoundScoreInput } from './RoundScoreInput';
import { SyncStatusNotice } from './SyncStatusNotice';
import { ThrowerBar } from './ThrowerBar';

interface ActiveGamePanelProps {
  game: LiveGameDerived;
  matchId: string;
  team1Name: string;
  team2Name: string;
  team1Id: string | null;
  team2Id: string | null;
  playerNames: Record<string, string>;
  canScore: boolean;
  rulesLabel: string;
  submitRound: ReturnType<typeof useRoundMutations>['submitRound'];
  undoLastRound: ReturnType<typeof useRoundMutations>['undoLastRound'];
  confirmGameComplete: ReturnType<typeof useGameFlow>['confirmGameComplete'];
  /** The test version of score entry (`?entry=steady`). */
  steadyEntry?: boolean;
}

/**
 * Why a won game cannot be ended yet, or null when it can.
 *
 * The totals the banner shows fold in every optimistic round, so they are only
 * safe to write down once nothing can take one back. A signal is not enough on
 * its own: reconnecting flips it back the moment the browser says so, while the
 * round it held is still on its way and can still be refused. Ending the game
 * in that gap would file a score — and a winner — that the recorded rounds go
 * on to disagree with.
 */
const endGameBlocker = (isOnline: boolean, roundSaveUnsettled: boolean): string | null => {
  if (!isOnline) return 'Waiting for a signal — the game cannot be ended until it comes back.';
  if (roundSaveUnsettled) {
    return 'Waiting for the last round to be filed — the game cannot be ended until it is.';
  }
  return null;
};

/** Which side is ahead, or null while the totals are level. */
const leaderSide = (totals: { team1: number; team2: number }): 1 | 2 | null => {
  if (totals.team1 === totals.team2) return null;
  return totals.team1 > totals.team2 ? 1 : 2;
};

/**
 * The game in progress: scoreboard, thrower pills, the score grid, undo, and
 * the round history. Lifted out of LiveMatchView, which was carrying this
 * whole screen inside one render function.
 */
export const ActiveGamePanel: React.FC<ActiveGamePanelProps> = ({
  game,
  matchId,
  team1Name,
  team2Name,
  team1Id,
  team2Id,
  playerNames,
  canScore,
  rulesLabel,
  submitRound,
  undoLastRound,
  confirmGameComplete,
  steadyEntry = false,
}) => {
  // Which thrower the scorer picked, if they overrode the automatic rotation.
  // Keyed by game and round so it clears itself when the round moves on.
  const [throwerOverride, setThrowerOverride] = useState<{
    key: string;
    team1: string | null;
    team2: string | null;
  } | null>(null);

  /** The last round this scorer filed, for the on-screen confirmation. */
  const [savedRound, setSavedRound] = useState<SavedRound | null>(null);

  /** A round held for the signal that the league then refused. */
  const [refusedRound, setRefusedRound] = useState<number | null>(null);

  const { soundEnabled, setSoundEnabled, playRoundSaved } = useRoundSavedSound();

  const isOnline = useOnlineStatus();
  const pausedRounds = usePausedRoundCount(matchId);
  const unsettledRounds = useUnsettledRoundCount(matchId);
  // A reload or closed tab loses rounds that are held or still sending; in-app
  // moves do not, so this is not useUnsavedChangesGuard.
  useBeforeUnloadWarning(unsettledRounds > 0);

  /**
   * A round held for a missing connection stays `isPending` for as long as the
   * signal is gone. Reading that as "saving" would freeze the whole panel — the
   * grids disabled, Undo blocked and the button spinning — for a round that is
   * already filed. Only a save actually on its way counts.
   */
  const isSavingRound = submitRound.isPending && !submitRound.isPaused;

  const overrideKey = `${game.game.id}:${game.nextRoundNumber}`;
  const override = throwerOverride?.key === overrideKey ? throwerOverride : null;
  const team1ThrowerId = override?.team1 ?? game.nextThrowers.team1ThrowerId;
  const team2ThrowerId = override?.team2 ?? game.nextThrowers.team2ThrowerId;

  /** Builds the selectable thrower buttons for one side of the current game. */
  const throwerOptions = (side: 1 | 2) =>
    (side === 1 ? game.players.team1 : game.players.team2).map((gp) => ({
      id: gp.player_id,
      name: playerNames[gp.player_id] ?? 'Player',
    }));

  /**
   * Tells the scorer their kept scores were dropped because the round moved
   * on under them — otherwise the taps would vanish with nothing said.
   */
  const announceDiscardedSelection = () =>
    toast({
      title: 'The round number moved',
      description: `Round ${game.nextRoundNumber} is now next, so your tapped scores were cleared.`,
    });

  // Every round save still in the cache, not just this component's latest one:
  // a round parked offline and now resuming is in neither `isPending` nor
  // `pausedRounds`, and that is the gap the game could be ended through.
  const roundSaveUnsettled = submitRound.isPending || unsettledRounds > 0;
  const endGameBlockedReason = endGameBlocker(isOnline, roundSaveUnsettled);

  /**
   * Why Undo is unavailable: the same two conditions that block ending a game,
   * read off the same answer so the two cannot drift apart.
   *
   * An undo names a game and a round number, not a row this scorer wrote. Fired
   * against a round that has not been filed yet, it deletes whatever is at that
   * slot instead — which can be the other scorer's round. So it waits for a
   * signal, and for every round tapped on this screen to be filed.
   *
   * This is narrower than `isSavingRound` on purpose. Reading a held round as
   * "saving" would freeze the grids and the save button too, which is what
   * `isSavingRound` exists to prevent; only Undo is unsafe while a round is
   * held, and only Undo is gated on it.
   */
  const undoBlocked = endGameBlockedReason !== null;

  const lastRound = game.rounds.length > 0 ? game.rounds[game.rounds.length - 1] : null;
  const gameWon = game.pendingWinnerSide !== null;
  // The optimistic round can win the game while the save is still in flight.
  // Stay mounted until it settles, so a failure that rolls the round back does
  // not take the scorer's tapped scores with it.
  const isEntering = canScore && (!gameWon || isSavingRound);
  // The test version says all of this in one line inside the entry panel.
  const showsNotices = !(steadyEntry && isEntering);
  const pendingWinnerName = game.pendingWinnerSide === 1 ? team1Name : team2Name;

  /**
   * Saves the next round using the currently selected throwers. Rejecting
   * tells RoundScoreInput to keep the tapped scores for a retry.
   */
  const handleSubmit = (submission: RoundSubmission): Promise<RoundSaveOutcome> => {
    const roundNumber = game.nextRoundNumber;
    const input = {
      gameId: game.game.id,
      roundNumber,
      team1Score: submission.team1Score,
      team2Score: submission.team2Score,
      team1ThrowerId,
      team2ThrowerId,
      team1Bags: submission.team1Bags,
      team2Bags: submission.team2Bags,
    };

    // The test version keeps "Round 4 saved" on screen until the next save, so
    // it goes now: round 4 can be undone and filed again, and not be saved yet.
    if (steadyEntry) {
      setSavedRound(null);
      setRefusedRound(null);
    }

    if (!isOnline) {
      // With no signal the save is parked, and its promise never settles until
      // the connection comes back — so awaiting it would leave the scorer stuck
      // on a round they have already filed. Fire it and say it is queued: the
      // optimistic round is in the log, the round number moves on, and the
      // notice above explains where it went. No "Round N saved": it has not
      // been.
      submitRound.mutate(
        input,
        // Later, when the signal is back. These run for the newest held round
        // only, and a refused round also raises a toast.
        steadyEntry
          ? {
              onSuccess: () => setSavedRound({ round: roundNumber, at: Date.now() }),
              onError: (error) => {
                if (!(error instanceof DuplicateRoundError)) setRefusedRound(roundNumber);
              },
            }
          : undefined
      );
      return Promise.resolve('queued');
    }

    return (
      submitRound
        .mutateAsync(input)
        // Say so plainly, whatever the realtime channel is doing. A duplicate
        // takes the catch below instead: that round is the other scorer's.
        .then((): RoundSaveOutcome => {
          setSavedRound({ round: roundNumber, at: Date.now() });
          playRoundSaved();
          return 'saved';
        })
        .catch((error: unknown): RoundSaveOutcome => {
          // Another scorer already recorded this round, so the tapped scores
          // are stale — resolve and let the grids clear for the next round.
          if (error instanceof DuplicateRoundError) return 'saved';
          throw error;
        })
    );
  };

  const undoLabel = lastRound
    ? `round ${lastRound.round_number} (${lastRound.team1_score}–${lastRound.team2_score})`
    : null;

  return (
    <div className="space-y-3">
      <GameScoreboard
        gameNumber={game.game.game_number}
        team1Name={team1Name}
        team2Name={team2Name}
        totals={game.totals}
        leaderSide={leaderSide(game.totals)}
        rulesLabel={rulesLabel}
      />

      {gameWon && (
        <GameWonBanner
          gameNumber={game.game.game_number}
          winnerName={pendingWinnerName}
          totals={game.totals}
          canScore={canScore}
          blockedReason={endGameBlockedReason}
          isConfirming={confirmGameComplete.isPending}
          onConfirm={() => {
            // Belt and braces: the button is already disabled for this, but a
            // completion written against totals a round can still take back is
            // not recoverable, so it is refused here too.
            if (endGameBlockedReason) return;
            confirmGameComplete.mutate({
              gameId: game.game.id,
              winnerTeamId: game.pendingWinnerSide === 1 ? (team1Id ?? '') : (team2Id ?? ''),
              finalTotals: game.totals,
              // Read now, not earlier: the game version this screen shows. A
              // reopen or a second scorer makes it stale and the end is refused.
              seenUpdatedAt: game.game.updated_at,
            });
          }}
        />
      )}

      {isEntering && (
        <>
          <ThrowerBar
            team1Label={team1Name}
            team2Label={team2Name}
            team1Options={throwerOptions(1)}
            team2Options={throwerOptions(2)}
            team1ActiveId={team1ThrowerId}
            team2ActiveId={team2ThrowerId}
            onChangeTeam1={(id) =>
              setThrowerOverride({ key: overrideKey, team1: id, team2: override?.team2 ?? null })
            }
            onChangeTeam2={(id) =>
              setThrowerOverride({ key: overrideKey, team1: override?.team1 ?? null, team2: id })
            }
            disabled={isSavingRound}
          />
          <RoundScoreInput
            roundNumber={game.nextRoundNumber}
            team1Name={team1Name}
            team2Name={team2Name}
            gameId={game.game.id}
            onSubmit={handleSubmit}
            roundKey={overrideKey}
            onSelectionDiscarded={announceDiscardedSelection}
            isSubmitting={isSavingRound}
            disabled={undoLastRound.isPending}
            steady={
              steadyEntry
                ? {
                    saved: savedRound,
                    refusedRound,
                    isOnline,
                    heldCount: pausedRounds,
                    totals: game.totals,
                  }
                : undefined
            }
          />
        </>
      )}

      {/*
        Below the score grids, not above them: a line that comes and goes
        above the grids moved every score button while the scorer was tapping.
        Both lines are about this scorer's own rounds, so a watcher sees
        neither.
      */}
      {showsNotices && <RoundSavedNotice saved={savedRound} />}

      {canScore && showsNotices && (
        <SyncStatusNotice isOnline={isOnline} pausedCount={pausedRounds} />
      )}

      {canScore && (
        <LiveScoringControls
          canUndo={lastRound !== null && !undoBlocked}
          isUndoing={undoLastRound.isPending}
          lastRoundLabel={undoLabel}
          onUndo={() =>
            lastRound &&
            undoLastRound.mutate({ gameId: game.game.id, roundNumber: lastRound.round_number })
          }
          soundEnabled={soundEnabled}
          onSoundEnabledChange={setSoundEnabled}
        />
      )}

      <RoundLog
        rounds={game.rounds}
        team1Name={team1Name}
        team2Name={team2Name}
        playerNames={playerNames}
      />
    </div>
  );
};
