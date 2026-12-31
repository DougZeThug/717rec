import React, { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { growingButton } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';
import { getBagBreakdown, isAmbiguousScore } from '@/utils/liveScoring/bagBreakdown';
import {
  clearRoundDraft,
  loadRoundDraft,
  saveRoundDraft,
} from '@/utils/liveScoring/roundDraftStorage';
import { cancellationNet } from '@/utils/liveScoring/scoring';
import type { BagBreakdown, SideSelection } from '@/utils/liveScoring/types';

import { RoundResult } from './RoundResult';
import { type RoundDelivery, RoundStatusLine } from './RoundStatusLine';
import { ScoreGrid } from './ScoreGrid';

export interface RoundSubmission {
  team1Score: number;
  team2Score: number;
  team1Bags: BagBreakdown | null;
  team2Bags: BagBreakdown | null;
}

/**
 * What became of a round the scorer filed. `queued` means it is held for a
 * connection that is not there yet — the grids clear either way, but a queued
 * round keeps its saved copy so a reload can hand the taps back.
 */
export type RoundSaveOutcome = 'saved' | 'queued';

interface RoundScoreInputProps {
  roundNumber: number;
  team1Name: string;
  team2Name: string;
  /** Keys the copy kept for a reload, so it comes back to the right game. */
  gameId: string;
  /**
   * Saves the round. Resolve to clear the grids; reject to keep the tapped
   * scores on screen so the scorer can retry without re-entering them. It must
   * return a promise: a synchronous callback cannot report a failed save, and
   * would silently go back to clearing the grids on every press.
   *
   * Resolving with `'queued'` says the round is held for a missing connection.
   * The grids still clear, because the round is filed as far as the scorer is
   * concerned and the next one has to be enterable — but the copy kept for a
   * reload stays, because nothing has reached the league yet.
   */
  onSubmit: (submission: RoundSubmission) => Promise<RoundSaveOutcome | undefined>;
  /**
   * Identifies the round the selections belong to. When it changes, the round
   * moved on and any kept selections are stale, so they are dropped.
   */
  roundKey: string;
  /** Called only when a round change actually threw away tapped scores. */
  onSelectionDiscarded?: () => void;
  isSubmitting: boolean;
  disabled?: boolean;
  /** The game score so far, repeated beside the round number. */
  totals: { team1: number; team2: number };
  /** Where this scorer's rounds are, for the line under Save Round. */
  delivery: RoundDelivery;
}

const EMPTY: SideSelection = { score: null, bagsIn: undefined };

const isResolved = (side: SideSelection) =>
  side.score !== null && (!isAmbiguousScore(side.score) || side.bagsIn !== undefined);

export const RoundScoreInput: React.FC<RoundScoreInputProps> = ({
  roundNumber,
  team1Name,
  team2Name,
  gameId,
  onSubmit,
  roundKey,
  onSelectionDiscarded,
  isSubmitting,
  disabled = false,
  totals,
  delivery,
}) => {
  // Seeded from the copy kept on the phone, so a reload — or the browser
  // reclaiming the tab while the screen was locked — hands the taps back
  // instead of asking the scorer to remember the round (UX audit LS-03). A
  // draft for an earlier round is not offered: somebody recorded that round
  // while they were away.
  const [restored] = useState(() => loadRoundDraft(gameId, roundNumber));
  const [team1, setTeam1] = useState<SideSelection>(() => restored?.team1 ?? EMPTY);
  const [team2, setTeam2] = useState<SideSelection>(() => restored?.team2 ?? EMPTY);
  const [hasFailed, setHasFailed] = useState(false);

  /** Keeps the copy in step with the grids. Cleared only once a round lands. */
  const remember = (next1: SideSelection, next2: SideSelection) => {
    if (next1.score === null && next2.score === null) clearRoundDraft(gameId, roundNumber);
    else saveRoundDraft({ gameId, roundNumber, team1: next1, team2: next2 });
  };

  // The store is written beside the setter rather than inside its updater: an
  // updater can be called twice and must stay free of side effects. Each tap is
  // one event, so reading this render's value is enough.
  const chooseTeam1 = (update: (prev: SideSelection) => SideSelection) => {
    const next = update(team1);
    setTeam1(next);
    remember(next, team2);
  };

  const chooseTeam2 = (update: (prev: SideSelection) => SideSelection) => {
    const next = update(team2);
    setTeam2(next);
    remember(team1, next);
  };

  // A failed save keeps the tapped scores for a retry, but they belong to one
  // round. If that round is recorded elsewhere the heading moves on, and saving
  // them now would file them under the wrong round number.
  // The round key, and the game and round it names, together. A held round's
  // copy has to be cleared under the round it was *filed from*, not the one now
  // on screen, and `gameId` travels with it because an admin reopening a game
  // swaps it under a component that does not remount.
  const settled = useRef({ key: roundKey, gameId, roundNumber });
  // Set while this scorer's own save is on its way, and cleared by the effect
  // below as soon as the round number settles again. The round moving because
  // *they* saved is not the round being taken away from them, so it must not be
  // announced — the taps on screen are the ones they just filed.
  const selfSaved = useRef(false);
  /**
   * The round key a *held* save was filed from, for as long as it is held.
   *
   * A save with no signal advances the round number the moment it is queued and
   * brings it back if the league later refuses it, so the number returning to
   * this key is that save settling rather than the round being taken away. It
   * is the held save that is tracked, not the direction the number moved: an
   * undo moves it backwards too, and that really is the round being taken away.
   */
  const heldSaveKey = useRef<string | null>(null);
  /**
   * The save these taps went out with, from the press until the grids are empty
   * or the league refuses it. `isSubmitting` comes a moment too late: a second
   * press before the next render would file the round twice.
   */
  const filing = useRef<symbol | null>(null);
  useEffect(() => {
    // Empty grids: these taps are filed, and the next round may be saved.
    if (team1.score === null && team2.score === null) filing.current = null;
  }, [team1.score, team2.score]);
  useEffect(() => {
    // The optimistic round bumps the round number the moment Save is pressed.
    // Ignore that; wait until the save settles and the number is real again.
    if (isSubmitting) return;
    if (settled.current.key === roundKey) return;
    const previous = settled.current;
    settled.current = { key: roundKey, gameId, roundNumber };
    // The round this scorer held coming back to them: `selfSaved` cannot see it
    // on its own, because queuing the round already spent it.
    const heldSaveCameBack = heldSaveKey.current === roundKey;
    const ownSave = selfSaved.current || heldSaveCameBack;
    selfSaved.current = false;
    // Once it is back the held save is spent. From here the round moving is
    // somebody else recording it, and the copy kept for a reload is stale.
    if (heldSaveCameBack) heldSaveKey.current = null;
    // Our own successful save has already emptied the grids, so there is
    // nothing to discard and nothing to announce. `isSubmitting` alone does not
    // prove that: the mutation can report itself finished a render before the
    // grids clear, and the taps are still on screen in that gap.
    const hadSelection = team1.score !== null || team2.score !== null;
    setTeam1(EMPTY);
    setTeam2(EMPTY);
    setHasFailed(false);
    // A round that moved on because somebody *else* recorded it makes the kept
    // copy stale, so it goes. One the scorer filed themselves does not: an
    // offline save advances the round number the moment it is queued, and that
    // copy is the only way back if the tab dies before the signal returns. The
    // same holds when a refused held save brings the number back — the grids
    // were emptied when it was queued, so the copy is all that is left of it.
    // A round that then moves on *again* is another scorer's, and clears it.
    if (!ownSave) clearRoundDraft(previous.gameId, previous.roundNumber);
    if (hadSelection && !ownSave) onSelectionDiscarded?.();
  }, [roundKey, isSubmitting, team1.score, team2.score, onSelectionDiscarded, gameId, roundNumber]);

  const ready = isResolved(team1) && isResolved(team2);
  // Not before the bags are picked too: until then the round is not settled.
  const net =
    ready && team1.score !== null && team2.score !== null
      ? cancellationNet({ team1: team1.score, team2: team2.score })
      : null;

  const handleSubmit = async () => {
    if (filing.current) return;
    if (!ready || team1.score === null || team2.score === null) return;
    const save = Symbol(roundKey);
    filing.current = save;
    selfSaved.current = true;
    heldSaveKey.current = null;
    setHasFailed(false);
    try {
      const outcome = await onSubmit({
        team1Score: team1.score,
        team2Score: team2.score,
        team1Bags: getBagBreakdown(team1.score, team1.bagsIn),
        team2Bags: getBagBreakdown(team2.score, team2.bagsIn),
      });
      // A late answer finds the round moved on and the grids emptied already.
      // The taps on screen are then the next round's.
      if (filing.current === save) {
        setTeam1(EMPTY);
        setTeam2(EMPTY);
      }
      // A queued round has not reached the league, so its copy stays: a reload
      // before the signal returns would otherwise lose it with nothing said.
      // The round it was filed from is remembered too, because a refusal will
      // bring the number back here and that is not the round being taken away.
      if (outcome === 'queued') heldSaveKey.current = roundKey;
      // `roundNumber` as this render saw it, which is the round that was filed
      // rather than whatever is on screen by the time the save settles.
      else clearRoundDraft(gameId, roundNumber);
    } catch {
      // Keep the tapped scores so the scorer can press Save Round again
      // instead of re-entering the round from memory. The failure toast is
      // already raised by useRoundMutations. Nothing was filed, so a round
      // change from here on is somebody else's and must still be announced.
      if (filing.current !== save) return;
      filing.current = null;
      selfSaved.current = false;
      setHasFailed(true);
    }
  };

  return (
    // data-score-entry: paper.css hides the site's offline bar while this is on
    // screen. The line under Save Round says the same and moves nothing.
    <div className="rounded-lg border bg-card p-3" data-score-entry>
      <div className="mb-2 flex gap-2 text-sm font-semibold">
        <span className="shrink-0">Round {roundNumber}</span>
        {/* The scoreboard is off the top of a small phone while tapping, so the
            running score is repeated here. */}
        <span className="tabular-nums text-muted-foreground">
          <span className="sr-only">Game score </span>
          {totals.team1}–{totals.team2}
        </span>
      </div>

      <div className="space-y-3">
        <ScoreGrid
          teamName={team1Name}
          accent="blue"
          selectedScore={team1.score}
          selectedBagsIn={team1.bagsIn}
          onSelectScore={(score) => chooseTeam1(() => ({ score, bagsIn: undefined }))}
          onSelectBagsIn={(bagsIn) => chooseTeam1((prev) => ({ ...prev, bagsIn }))}
          disabled={disabled || isSubmitting}
        />
        <ScoreGrid
          teamName={team2Name}
          accent="red"
          selectedScore={team2.score}
          selectedBagsIn={team2.bagsIn}
          onSelectScore={(score) => chooseTeam2(() => ({ score, bagsIn: undefined }))}
          onSelectBagsIn={(bagsIn) => chooseTeam2((prev) => ({ ...prev, bagsIn }))}
          disabled={disabled || isSubmitting}
        />
      </div>

      <RoundResult net={net} team1Name={team1Name} team2Name={team2Name} />

      <Button
        type="button"
        // scroll-mb: its focus outline stops above the tab bar too.
        className={cn(growingButton, 'min-h-[48px] w-full scroll-mb-2 text-base')}
        onClick={handleSubmit}
        disabled={!ready || isSubmitting || disabled}
      >
        {isSubmitting ? 'Saving…' : 'Save Round'}
      </Button>

      <RoundStatusLine
        {...delivery}
        roundNumber={roundNumber}
        hasScores={team1.score !== null || team2.score !== null}
        isSubmitting={isSubmitting}
        hasFailed={hasFailed}
      />
    </div>
  );
};
