# Finishing the match

## Summary

When one side has won two games, the match is decided — but nothing outside the
match knows yet. **An admin confirms each live result before it counts** (Doug,
2026-12-24): a team scores its own match, so it cannot also make the result
official. Confirming the **official result** is the moment live scoring stops
being a private scoreboard and becomes a league record: standings move, team
records change, and per-player statistics are counted.

This document owns the decided state, the confirm-result dialog, the read-only
review that follows, and the admin's ability to reopen the whole match. It is the
one true commit in live scoring; everything else is preparation.

## The simple case

The second game is ended. A bordered panel says "_Team name_ wins the match 2–0",
with the line "The games are saved. An admin must confirm this result before
standings count it." The teams are finished here.

An admin opens the match from **Live results to confirm**, the first card on the
League Night tab. They read "Check the games, then confirm the result. Standings
count it after that." and a full-width button, "Confirm official result". Pressing
it opens a dialog listing every completed game with its score and winner.
"Confirm result" writes it; "Not yet" does not.

On success a toast says "Match result saved — Final: 2–0. Standings updated." The
screen is replaced by a review: a trophy, the winner, the game wins in large
figures, a recap, the games, a player statistics table, and the round-by-round
history for every game.

An admin, and only an admin, sees one more control at the foot of the review: a
red-edged "Reopen match (admin)".

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> decided : one side reaches two game wins
    decided --> confirming : admin presses Confirm official result
    confirming --> decided : press Not yet (nothing changes)
    confirming --> saving : press Confirm result
    saving --> review : the result is written (commit — standings move)
    saving --> decided : failed (nothing written)
    saving --> review : already saved by someone else (no second write)
    review --> setup : an admin reopens the match (the result is reversed)
```

### Arrive

The decided panel appears as soon as the games say one side has two wins. Like
the game-won banner, it is **worked out rather than stored**, so it survives
reloads and appears on both scorers' screens at once.

For either team's scorer, a ghost button offers "Reopen Game N to fix a score"
for the most recently completed game — the last chance to correct a score before
the result becomes official. See
[`correct-a-round.md`](correct-a-round.md).

The full round history for the whole match is shown below.

A spectator sees the winner panel and the history, and no buttons.

**Nothing is written when the match becomes decided.**

### Leave without changing anything

Nothing is recorded. **The match stays decided-but-unsaved indefinitely.** As far
as the schedule, the standings, and every team's record are concerned, this match has not been played. The scorer's screen says an admin must confirm it.

The **Live results to confirm** card, first on the admin League Night Status tab,
lists every match live scoring decided that has no recorded result, newest first,
with both team names and the game score. It checks again every minute. Each row links
to that match's live scoring screen so an admin can check the games and press
"Confirm official result". The card is a read-only detector: it never writes a
result itself.

It lists the **active season only**. Archiving a season moves and deletes only
completed matches and then resets every team's record to zero, so a
decided-but-unsaved match from an old season stays behind for good — and saving
it would add last season's result to this season's standings. Those matches are
therefore left alone rather than offered, and with no active season the card
says so instead of reporting all clear.

### Begin editing

There is nothing to edit. A scorer can reopen the last game. An admin can do that
or confirm the result.

### While editing

Pressing "Confirm official result" opens a confirmation that lists every completed
game — its number, its score, and who won it — so the admin can check the whole
match before committing. Its choices are "Not yet" and "Confirm result".

If a previous attempt failed, the failure is shown **inside the panel** as a
persistent alert headed "Could not confirm result", with the reason, rather than
only as a toast that has since disappeared. This is the only place in the app
that keeps a failure visible after its toast has gone.

### Submit

Pressing "Confirm result" writes the official result. The button reads "Confirming
result…". This write is **not optimistic**; the screen waits.

Three outcomes:

**Saved.** A toast: "Match result saved — Final: _N_–_N_. Standings updated." The
match, the schedule, the standings, and every team record are re-fetched. The
screen becomes the review.

**Already saved.** If another admin, or a different admin tool, already recorded this match's result, the write does nothing and
a plain toast says "Match already finalized — The official result was already
recorded." **This is not treated as an error**, and the screen still moves to the
review.

**Failed.** Before it says so, the app reads the match back, because a save can
land on the server and only the reply be lost (a phone on gym wifi). The button
keeps reading "Confirming result…" while it checks, so it cannot be pressed twice.

- If the match now has a result, the save did land. A toast says "Match result
  saved — The connection dropped, but the result was saved. Standings updated."
  The match, the schedule, the standings and every team record are re-fetched,
  and the screen becomes the review.
- If it has no result, a red toast says "Could not finalize match" with the
  reason, and the alert appears in the panel. Nothing is written and the admin
  can try again.

If the read-back also fails (still no connection), the app cannot tell, so it
reports the failure. Pressing Confirm again is safe (see the note below).

> **Technical note:** saving is idempotent — asking twice records the result
> once. That is what makes the "already finalized" case safe rather than
> dangerous, and it is why two admins both pressing confirm cannot double-count a
> match.

### The review

Once the result is saved, the whole screen becomes read-only for everyone,
scorers included. It shows:

- The winner, and the game wins in large figures, the winner's first.
- A **recap**, worked out from the rounds: the **top performer** (points per
  round), the **lowest off-board rate** (the smallest share of bags off the
  board) and the **closest game** (the smallest margin). The closest game names
  the winner and puts the winner's score first ("Tossers won 21–17"). With no
  winner on record, or one that does not have the higher score, each score stands
  beside its own team. Until 2026-12-27 the last two were called "Most
  Consistent" and "Key Game", and the score was always first team, then second.
- Every game with its final score, in fixed team columns named above the list.
- A **player statistics table**: rounds thrown, points, points per round, bags in
  the hole, bags on the board, and four-baggers, per player.
- The **round-by-round history**, grouped by game when there was more than one.

Points per round is shown as a dash rather than zero for a player who threw no
rounds, so an absent player is never made to look bad by a 0.00.

### Reopening the match

Only an admin sees "Reopen match (admin)". It asks first, and the dialog is
explicit about what it does:

> The official result is removed and both team records are reverted. The scored
> games and rounds are kept so you can correct them and save the result again.
> Standings update immediately.

On success a toast says "Match reopened — The official result and team records
were reverted.", or, if there was nothing to reverse, "Nothing to reopen — This
match has no recorded result." The screen returns to whatever stage the games
themselves say it is at, and scoring is possible again.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                | Changed while editing                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The user's role      | **Confirming the result and reopening the match both need admin**, unlike reopening a game, which any scorer can do. The database refuses anyone else.                                                                                                        | Losing admin leaves the button on screen until the screen refetches; the write then fails. |
| The record's state   | A decided match shows the decided panel. A saved one shows the review. The review is read-only for every role.                                                                                                                                                | Another admin confirming first moves this screen to the review, mid-dialog.                |
| The season's state   | No effect on saving. The result feeds the season the match belongs to.                                                                                                                                                                                        | No effect.                                                                                 |
| Viewport             | The review is a long scroll on a phone; the statistics table scrolls sideways inside its own box. The match score in the decided panel ("wins the match 2–0") and each game score in the save dialog stay on one line (measured at 768 and 1024 pixels wide). | No effect.                                                                                 |
| Keys the app honours | Both dialogs are proper dialogs: Escape closes, focus is trapped and returns.                                                                                                                                                                                 | Escape is the same as "Not yet" or "Cancel".                                               |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                       | While editing or submitting                                                                                                                                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | Nothing to cancel.                                                          | **Escape closes either dialog and nothing is written.** It cannot stop a save already sent.                                                                                                                                  |
| In-app navigation away, or switching tab within the page    | The match stays decided-but-unsaved, indefinitely.                          | A save already sent still completes. The admin never sees the toast, but the result is recorded and the standings have moved.                                                                                                |
| Browser back or forward                                     | As above.                                                                   | As above.                                                                                                                                                                                                                    |
| Reload, or the tab closed                                   | The decided panel returns, worked out from the games.                       | A sent save may have landed. Reloading shows which: the review means it did.                                                                                                                                                 |
| Network lost mid-request                                    | The match will not load.                                                    | If the save landed and only the reply was lost, the read-back finds the result and the screen becomes the review. Otherwise "Could not finalize match" with the reason, and the alert stays in the panel. Nothing is queued. |
| The request fails or times out                              | Not applicable.                                                             | As above. The persistent alert means the admin still knows about it after the toast has gone.                                                                                                                                |
| The session expires                                         | Watching still works.                                                       | The write fails with the league's refusal as the message.                                                                                                                                                                    |
| The same record changed in another tab, or by another user  | A scorer may reopen a game from under this panel, withdrawing the decision. | **If another admin confirms first, this one does nothing and says "Match already finalized".** Nothing is double-counted. This is the case the idempotent write exists for.                                                  |
| Browser autofill or a password manager writes into the form | No effect.                                                                  | No effect.                                                                                                                                                                                                                   |
| The window loses focus                                      | No effect.                                                                  | No effect.                                                                                                                                                                                                                   |

After an interrupt, whether the result was saved is answered by the screen: the
review means yes, the decided panel means no. There is no third state.

## Interactions with other systems

**Permissions and roles.** Confirming the result and reopening the match need
admin; scoring and reopening a game need the right to score. See
[`start-a-live-match.md`](start-a-live-match.md#who-may-score).

**Season scoping.** The result feeds the season the match belongs to. See
[`foundations/seasons.md`](../foundations/seasons.md).

**Validation and error display.** The failure is shown twice — as a toast and as
a persistent alert — which is better than anywhere else in the app.

**Unsaved changes.** A decided-but-unsaved match is the app's longest-lived
unsaved state. The scorer's screen says it waits for an admin, and the admin
**Live results to confirm** card lists it until an admin confirms it.

**Optimistic updates and rollback.** Neither saving nor reopening is optimistic.

**Realtime.** Both scorers' screens move to the review when an admin confirms.

**Offline.** Nothing can be saved.

**Toasts and notifications.** Success, already-saved, and failure each have their
own wording, and all three carry real information. No push notification is sent
to anyone when a match is resulted.

**URL state.** Nothing changes; the match id is already the address.

**On a phone.** The review is long; the statistics table scrolls sideways.

**Accessibility.** The player statistics table sits in a region named "Player
stats" that the keyboard can reach with Tab, so a keyboard user can scroll it
sideways. It shows a focus ring (changed 2026-11-10). Both dialogs are announced. The screen becoming the review is
not, so a screen reader user is moved to entirely new content silently.

**Side effects the user can notice.** Standings move, both teams' records
change, per-player season statistics count the match (they leave out every match
that is not confirmed), and power scores are recalculated on
the server. Because the recalculation happens after the write returns, **a user
who looks immediately sees the match completed but the numbers not yet moved.**
See [`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Badges are awarded here**, in the same transaction as the result, by the same
routine the ordinary score path uses. Both teams' badges are recomputed. See
[`stats/badges.md`](../stats/badges.md).

## Edge cases

- **A decided match counts for nothing** until an admin
  confirms it. The teams have played, the app knows who won, and the standings do
  not. The live screen and the admin **Live results to confirm** card say so, but
  `/schedule` still shows the match as an upcoming "vs" fixture, with no score.
- **Saving twice is safe.** The second attempt reports that it was already done.
- **"Already finalized" is not an error** and does not stop the screen moving on.
- **Reopening reverses records but keeps the rounds**, so a match can be
  corrected and re-saved. An admin correcting a finalised match no longer has to
  come here to do it: **Reopen & re-save result** in Live Corrections does both
  halves in one press. See
  [`admin/correct-a-live-match.md`](../admin/correct-a-live-match.md).
- **Reopening a match needs admin; reopening a game does not.** The two controls
  look similar and have very different reach.
- **Points per round is a dash, not zero**, for a player who threw nothing.
- **The review is read-only for scorers too.** A scorer who spots a mistake after
  the result is confirmed must find an admin.
- **The recap is computed, not stored**, so it is recomputed on every visit and
  will change if the rounds are ever corrected.
- **A match resulted by an admin elsewhere** — through the bulk score tools —
  puts this screen straight into the review with rounds that may not match the
  recorded score. That disagreement is no longer invisible: the **Matches that
  disagree with their rounds** card on the admin dashboard lists every match in
  the active season whose result and rounds do not agree.

## Open questions and verification

- Resolved: a decided-but-unsaved match used to be invisible everywhere. It was
  treated as a bug ([B-04](../bug-triage.md#b-04-a-decided-live-match-that-is-never-saved-counts-for-nothing-and-nothing-surfaces-it))
  and the admin card now lists it. Since 2026-12-24 the scorers' screen also says
  that an admin must confirm. One part of that gap is still open: `/schedule`
  still shows the match as an upcoming "vs" fixture to everyone who may not score it.
- Resolved: **a match could disagree with its own rounds with nothing saying
  so.** The review still shows the recorded winner and game wins in the header
  and the rounds' totals below, and still does not reconcile them — but the state
  is now listed. It was treated as a bug
  ([B-19](../bug-triage.md#b-19-live-corrections-can-leave-a-match-disagreeing-with-itself)).
  What the review screen itself shows in that state is still not confirmed by
  hand.
- Corrected twice on review: an earlier draft said badge processing runs on
  finalise; at the time it did not, and that was raised as
  [B-32](../bug-triage.md#b-32-live-scored-matches-award-no-badges). It has since
  been fixed, so the original draft now describes the product again. Not
  confirmed by hand: how long standings take to reflect a saved result, and
  whether power scores visibly lag.
- Not confirmed by hand: whether the recap's three picks read sensibly for a
  short match.
- Not confirmed by hand: whether the player statistics table is usable on a phone.
- Not confirmed by hand: whether reopening a match that was resulted by an admin
  tool, rather than by live scoring, behaves the same way.
- Assumption: no notification is sent when a match is resulted. Nothing in the
  finalise path sends one, but a database trigger could.

Verified against `717rec` commit `ea5c8f4`, except the scores that stay on one line (Viewport row), which changed after that commit (the tablet score-text fix, commits `d96c454` to `0ca8b0f`). It was measured in a real browser against fake data, not on a real phone or tablet.
