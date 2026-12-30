# Correcting a round

## Summary

Scorers get rounds wrong. This document owns the two ways to put one right:
**undoing the last round** of the game in progress, and **reopening a game that
has already been ended** so its rounds can be reached again.

Both work because nothing in live scoring is stored as a running total. Every
score on the screen is worked out from the round history each time it is drawn,
so removing a round removes its effect completely and instantly — including from
the thrower rotation.

Undoing is available to any scorer. Reopening a game is too, and both ask before
they act. Reopening the whole match after the result is saved is admin-only and
is owned by [`finish-the-match.md`](finish-the-match.md).

## The simple case

The scorer taps 6 when they meant 4. They press Save Round before noticing.

An "Undo last round" button sits to the right, under the round input. They press
it. A dialog asks "Undo last round?" and explains: "This removes round 7 (6–0)
from Game 1. You can re-enter it afterwards." They press "Undo round".

The round disappears from the history, the totals go back, the round number
returns to 7, and the thrower bar goes back to whoever was up. They enter the
round again correctly.

If the mistake was in a game that has already been ended, there is a quieter
route: a ghost button under the setup panel reading "Reopen Game 2 to fix a
score". Pressing it makes that game current again, with all its rounds, and the
undo button becomes available inside it.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> playing : a game is in progress with at least one round
    playing --> confirming : press Undo last round
    confirming --> playing : press Keep round (nothing changes)
    confirming --> undoing : press Undo round
    undoing --> playing : the round is deleted (commit) — totals and rotation go back
    undoing --> playing : failed (rolled back) — the round returns
    [*] --> ended : a game has been ended
    ended --> playing : press Reopen Game N (commit)
```

### Arrive

**Undo** appears whenever the current game has at least one round and the user
may score. It is a small outlined button, right-aligned, reading "Undo last
round". It is dead when there is nothing to undo, while a save or an undo is in
flight, while the game is being ended, **with no signal**, and **while any round
tapped on this screen is still waiting to be filed**. The sync notice above it
says which of the last two it is. A round that is not filed yet has nothing at
the league to remove.

It stays available **after the game has been won but before it is ended**, which
is deliberate: the win banner says so in as many words — "Wrong score? Undo the
last round instead of ending the game."

**Reopen a game** appears in two places, both as a quiet ghost button: under the
setup panel for the next game, and under the winner panel once the match is
decided. It names the game it will reopen — "Reopen Game 2 to fix a score" — and
always the **most recently completed** game, never an earlier one.

Nothing is written by either button appearing.

### Leave without changing anything

Nothing is recorded. Neither button does anything until it is pressed and, for
undo, confirmed.

### Begin editing

Pressing "Undo last round" opens a confirmation rather than acting. The dialog
names the round, its score and its game, and promises that re-entering is
possible. Its two choices are "Keep round" and "Undo round".

**The question is about that one round, or it is over.** The match can change
while it is open: the other scorer saves the next round, removes this one, enters
it again, or an admin corrects it. Then the whole question goes away, with its
"Undo round", and the same box says what happened (2026-12-29):

| What happened                        | What the box says                                           |
| ------------------------------------ | ----------------------------------------------------------- |
| The other phone saved the next round | "Round 8 was saved. Nothing was removed."                   |
| The round was removed                | "Round 7 is already removed. Nothing else was removed."     |
| It was removed and entered again     | "Round 7 was entered again. Nothing was removed."           |
| It has another score now             | "Round 7 was changed to 9–3. Nothing was removed."          |
| The signal went                      | "There is no signal. Nothing was removed."                  |
| The right to score has gone          | "You can’t score this match any more. Nothing was removed." |
| The next game started                | "Game 2 is on the screen now. Nothing was removed."         |

Its one button is **Check score**. That closes the box and puts the focus on the
score of the game; Escape does the same. A question that is over does not come
back, also not when the signal does: the scorer presses "Undo last round" again,
and the new question is about the round that is last then. If the game was ended
on another phone, the box closes and a toast says "The undo was closed. Nothing
was removed."

**It can be read at 200% text on a 320-pixel phone.** All the questions in live
scoring wrap their words and buttons inside the box, and scroll when they are
taller than the screen (2026-12-29).

**Reopening a game asks first.** The prompt is headed "Reopen Game 2?" and says
"This puts Game 2 back in progress so a score can be corrected. Its rounds are
kept. The other team's scorer is told, and their screen changes too." The choices
are "Keep game closed" and "Reopen game". Nothing is written until the second
press.

> Until B-17 was fixed it acted on the first press — the one destructive-looking
> action in live scoring with no confirmation, while undoing a single round, a
> far smaller change, always asked. See [`bug-triage.md`](../bug-triage.md).

### While editing

Nothing lives between pressing and confirming except the open dialog. There is no
multi-round undo, no selection of which round to remove, and no history of
corrections.

**Only the last round can be undone.** To remove an earlier one, every round
after it must be undone first, one at a time, each with its own confirmation.

### Submit

**Undo is optimistic.** The round vanishes from the history and the totals go
back at once. The button reads "Undoing…".

On success the match is re-fetched and the other scorer's screen loses the round
too, over the realtime connection.

**The app looks twice before it removes anything**: at its own copy of the match
at the press, and at the league's copy just before the removal. If the round is
no longer the last one, or is not the same round any more, nothing is removed and
a toast headed "The rounds changed" says what happened and asks for a new press.

On failure the round comes back exactly where it was and a red toast says "Could
not undo round" with the reason. A round that another phone removed first does
not come back. If only the answer is lost and the league says that the round is
gone, the undo worked, and nothing is said. If the league cannot be reached again, the
toast says "We could not confirm the undo. When the signal is back, check the round
log before the next round." No request of an undo waits longer than five seconds.

**Reopening a game is not optimistic.** The screen waits. On success the ended
game becomes the current game, its rounds return to the round input's view, and
the setup panel or winner panel disappears. A toast says "Game 2 reopened — A
scorer reopened it to correct a score. It is in progress again." On failure a red
toast says "Could not reopen game" with the reason and nothing changes. If the
database changes no game (the match is officially finished, or the scorer's
permission has gone), the toast says "Nothing was reopened. This match may
already be finished, or you can no longer change it. Refresh the page."

**Everybody watching the match is told, not just the person who pressed it.** The
notice is raised by the live connection rather than by the button, so it reaches
both scorers and any admin on the same match. That is why the person acting sees
it once and not twice.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                   | Changed while editing                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| The user's role      | Both controls need the right to score. Notably **reopening a game is not admin-only** — any approved member of either team can do it, which is deliberate. Spectators see neither.               | Losing the right to score leaves the buttons on screen until the screen refetches; the write then fails. |
| The record's state   | Undo needs at least one round in the current game. Reopen needs at least one completed game. Neither appears on an officially completed match.                                                   | If the last round changes, the open question is replaced by what happened.                               |
| The season's state   | No effect.                                                                                                                                                                                       | No effect.                                                                                               |
| Viewport             | Both are comfortable tap targets: undo is 44 pixels high. On a phone the confirmations are centred boxes with a 16-pixel gap each side; they were full-width before the 2026-11-09 phone polish. | No effect.                                                                                               |
| Keys the app honours | The dialogs are proper dialogs: Escape closes them, Tab is trapped inside, focus returns to the trigger on close.                                                                                | Escape cancels the confirmation without undoing.                                                         |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                      | While editing or submitting                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | Nothing to cancel.                                                                                                                                                                                         | **Escape closes the undo confirmation and nothing is undone**, the same as pressing "Keep round". It cannot stop an undo already sent.                                                                                                                                                                               |
| In-app navigation away, or switching tab within the page    | Nothing lost.                                                                                                                                                                                              | An undo already sent still completes. The scorer returns to a match with the round gone and no message explaining it.                                                                                                                                                                                                |
| Browser back or forward                                     | Nothing lost.                                                                                                                                                                                              | As above.                                                                                                                                                                                                                                                                                                            |
| Reload, or the tab closed                                   | The buttons return in the same state.                                                                                                                                                                      | A sent undo may have landed. The round history after reloading says which.                                                                                                                                                                                                                                           |
| Network lost mid-request                                    | The match will not load.                                                                                                                                                                                   | Nothing is queued. The app asks the league if the round is still there. If it is gone, the undo worked: it stays removed, with no toast. If it is still there, it comes back and a red toast gives the reason. If the league does not answer, it comes back and the toast says that the undo could not be confirmed. |
| The request fails or times out                              | Not applicable.                                                                                                                                                                                            | As above.                                                                                                                                                                                                                                                                                                            |
| The session expires                                         | Watching still works.                                                                                                                                                                                      | The write fails with the league's refusal as the message.                                                                                                                                                                                                                                                            |
| The same record changed in another tab, or by another user  | **The dangerous case.** The other scorer may save a new round between this scorer opening the confirmation and pressing Undo. The dialog then says that a newer round came in and offers only Check score. | Undo names that one stored round, so it can never remove another. If the round has gone, was entered again, was corrected, or is not the last one any more, nothing is removed and the app says which.                                                                                                               |
| Browser autofill or a password manager writes into the form | No effect.                                                                                                                                                                                                 | No effect.                                                                                                                                                                                                                                                                                                           |
| The window loses focus                                      | No effect.                                                                                                                                                                                                 | No effect.                                                                                                                                                                                                                                                                                                           |

After an interrupt the totals are recomputed from whatever rounds survive, so the
screen is never wrong — only possibly not what the scorer expected.

> **Technical note:** undo deletes the stored row by its own id, together with its
> game, round number and both scores, so two scorers undoing at the same moment
> cannot remove two different rounds. The database refuses to remove an earlier
> round for a scorer, but not for an admin. If an admin's removal and another
> phone's next round reach the league in the same moment, both go through. The
> app then says so and points at the round log, also when the log comes back late.

## Interactions with other systems

**Permissions and roles.** Both controls need the right to score, and neither
needs admin. See
[`start-a-live-match.md`](start-a-live-match.md#who-may-score).

**Season scoping.** None.

**Validation and error display.** Nothing is validated; a round either exists to
be removed or does not. Failures carry the league's own message.

**Unsaved changes.** None. Both actions are immediate.

**Optimistic updates and rollback.** Undo is optimistic and rolls back on
failure. Reopening a game is not.

**Realtime.** An undo by one scorer removes the round from the other's screen. A
reopen by one scorer changes the other's screen **and tells them why**.

**Offline.** Neither works.

**Toasts and notifications.** A successful undo says nothing — the round simply
disappears, which is the clearest possible confirmation. A successful reopen says
"Game 2 reopened", on every screen watching the match rather than only the one
that pressed it, because a game changing under a scorer who did not act needs an
explanation. Everything else is failures only.

**URL state.** Nothing.

**On a phone.** Both are built for it.

**Accessibility.** Both confirmations are proper dialogs with a title and a
description, so a screen reader hears what is about to happen before it
happens.

**Side effects the user can notice.** None until the result is saved. Correcting
rounds after the result is saved needs the match reopened first, which does have
side effects; see [`finish-the-match.md`](finish-the-match.md).

## Edge cases

- **Only the last round can be undone.** Fixing round 3 of a twenty-round game
  means twenty confirmations.
- **Undo is available after the game is won**, and the banner tells the scorer to
  use it rather than ending the game.
- **Fixed: reopening a game had no confirmation** while undoing one round had
  one, which was the wrong way round in terms of how surprising each is. Both
  ask now.
- **Only the most recent completed game can be reopened.** Fixing Game 1 after
  Game 2 has been ended means reopening Game 2 first.
- **Fixed: a successful reopen was silent.** The screen changed and nothing said
  why — including on the other team's screen, which the person acting could not
  see. Both screens are now told.
- **Undoing every round of a game** leaves a game in progress with no rounds,
  which is the same state as one just started.
- **The undo dialog is about the round it captured when it opened.** When that is
  no longer the last round, the question is replaced by what happened.
- **No screen shows a record of a correction.** Nothing in the app shows that a
  round was entered and removed. The database does keep one: an undo writes a row
  naming the scorer and the time, once migration `20261120130000` is applied
  (read with SQL only, `OPERATIONS.md` section 6h). Entering a round is not
  logged.

## Open questions and verification

- **Settled: reopening a game stays available to any scorer, and now asks.** An
  opposing team's scorer can still reopen a game the other side has just won —
  the league kept it that way deliberately, because a scorer at the field
  correcting a score should not have to find an admin. What changed is the
  friction and the trace: it asks first, and both screens are told. Restricting
  it to an admin, as reopening the _match_ is, was the alternative and was not
  taken. See [`bug-triage.md`](../bug-triage.md) B-17.
- **Settled: the person who pressed the button is told too, every time.** The
  notice is raised by the live connection, so it reaches every screen watching
  the match at once. That left the scorer who did it depending on a race they
  could lose: their own screen refreshes as soon as the write lands, and when
  that refresh arrived first the notice was skipped and they were told nothing.
  The reopen now leaves a note of what the game looked like beforehand, claimed
  once, so the count is one whichever signal wins. See
  [`bug-triage.md`](../bug-triage.md) B-47.
- Still worth checking with two devices: that the notice really does reach the
  other scorer's screen. Both orderings are covered by tests, but neither has
  been watched on two real phones.
- **Settled: undoing a round that the other scorer has already undone says so.**
  The message is "Round 7 is already removed."
- Not confirmed by hand: how the round history looks mid-undo, given the removal
  is optimistic.
- Not confirmed by hand: whether the thrower bar visibly steps back when a round
  is undone.
- Assumption: reopening a game does not delete its rounds. The service reopens
  rather than clears, but this was not observed.

Verified against `717rec` commit `ea5c8f4`.
