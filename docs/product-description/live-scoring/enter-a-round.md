# Entering a round

## Summary

Entering a round is the core loop of a live match: it is done twenty or thirty
times in a game and it has to be fast enough to do between throws, on a phone, at
a venue. The scorer taps each side's score for the round, answers one extra
question when the score is ambiguous, and saves.

Only the difference counts. A round where both sides score four is a wash and
adds nothing to either total.

This document owns the round input, the thrower bar, and saving a round. Undoing
one is owned by [`correct-a-round.md`](correct-a-round.md); reaching 21 is owned
by [`finish-a-game.md`](finish-a-game.md).

## The simple case

The scoreboard at the top shows the game number, both totals, who is leading, and
the rule in words: "First to 21, win by 2".

Under it, the thrower bar names who is up for each side, already chosen. Under
that, a panel headed "Round 7" holds two grids of numbers, one per team, coloured
blue and red.

The scorer taps 6 on the blue grid. The numbers give way, in the same box, to
"How many in the hole?" and the two ways to make 6. They tap "2 in / 0 on". They
tap 0 on the red grid. Large type right
above Save Round reads "_Blue team_ +6". They press "Save Round".

The totals move, the round appears at the top of the round history, the grids
clear, and the thrower bar advances to the other player on each side. Round 8 is
ready.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> empty : a game is in progress
    empty --> partial : tap a score for one side
    partial --> partial : tap a score for the other side
    partial --> ambiguous : the score tapped is 3, 4, or 6
    ambiguous --> partial : answer how many bags went in
    partial --> saving : press Save Round (both sides resolved)
    saving --> empty : saved (commit) — grids clear, throwers advance
    saving --> partial : failed (rolled back) — the tapped scores stay, ready to retry
    partial --> empty : the round was recorded elsewhere — scores dropped, scorer told
```

### Arrive

The panel is headed with the number of the next round, worked out as one more
than the highest round already recorded in this game. Both grids start empty and
nothing is selected. "Save Round" is present but dead.

The thrower bar above already names somebody for each side, worked out from the
round history: **whoever threw last for that side, the other player throws
next.** With one player on a side, that player always throws. Before the first
round, the first player picked in setup throws.

> **Technical note:** the next thrower is derived from the saved rounds every
> time rather than being remembered, so undoing a round, correcting one, or
> reloading the page all leave the rotation correct. A round saved with nobody
> named for a side does not reset that side's rotation; the app looks back for
> the most recent round where somebody _was_ named.

### Leave without changing anything

Nothing is recorded. A round is only ever created by pressing Save Round.

### Begin editing

Tapping a number on either grid selects it. The grid offers **0 to 10 and 12**.
Eleven is missing on purpose: four bags are thrown, a bag in the hole is worth
three and a bag on the board is worth one, so 11 cannot happen.

**Three scores are ambiguous — 3, 4, and 6** — because each can be reached two
ways. Tapping one of them swaps that team's numbers for a question in the same
box: "_Team_: 6 points", "How many in the hole?", the two legal ways ("1 in / 3
on", "2 in / 0 on") and "Change points":

| Score | The two ways to get it                      |
| ----- | ------------------------------------------- |
| 3     | three bags on the board, or one in the hole |
| 4     | four on the board, or one in and one on     |
| 6     | one in and three on, or two in              |

Every other score has exactly one answer and no second question is asked.
Changing the score after answering clears the answer, so the question is asked
again.

**Nothing moves.** The box keeps its size, so the other grid and Save Round stay
where they are. The chosen way turns orange with a tick and stays on screen until
the round is saved. "Change points" brings the numbers back with the old score
still marked; nothing is lost until another number is tapped. (Until 2026-12-28
the question opened under the grid and pushed the second grid down about 92
pixels. Doug kept that on 2026-11-11 and replaced it on 2026-12-28.)

**A double tap picks nothing.** A second tap in the same spot (24 pixels, about
half a finger) within 0.6 seconds of the box swapping is ignored. A tap anywhere
else counts at once. With a keyboard the focus goes to the question, not to an
answer, so a held Enter key cannot answer it.

**This can drop a tap the scorer meant.** "2 in / 0 on" opens over the 6, and
"0 in / 4 on" opens over the 4. A scorer who taps the number and then that answer
in the same spot, inside 0.6 seconds, must tap the answer once more. No wrong
answer is stored: the box still asks, and Save Round stays dead. A tap on the
middle of the answer is more than 24 pixels from the 6 and counts at once. The
same 0.6 seconds protect the number under "Change points".

Nothing is written to the league by tapping. The selection is kept on the phone
until it is saved, and a line under Save Round says so: "Round 7 is on this phone
only. Not saved yet."

### While editing

Once both sides have a full answer, the round's result shows in large type right
above Save Round: "_Team name_ +N", or "**Wash**" when the two are equal. This is
the only place the cancellation rule is shown. Until then the same space says
"Finish both teams to see the result." The result waits for the bags too: a 6 with no
bag answer is not a finished round. **The winner's name is always whole**, at any text
size, so two teams that start with the same words cannot be confused. The space is
there from the start, as tall as the tallest result of these two teams, so nothing
moves when the result comes. (Until 2026-12-30 it was two lines high and a longer name
was cut. Until 2026-12-28 this was small grey text at the top right of the panel, away
from the button.)

The game score is repeated beside "Round 7", because the scoreboard is off the top
of a small phone.

The thrower bar can be overridden. Tapping a different name changes who is
recorded for the coming round. **The override applies to that round only** — once
it is saved, the rotation resumes from the round history, so an override is a
one-off correction rather than a change of order.

The grids are disabled while a save is in flight and while an undo is in flight,
so the scorer cannot get ahead of the app.

"Save Round" stays dead until **both** sides have a resolved score — a number,
and an answer to the bags question if one was asked.

### Submit

Pressing "Save Round" writes the round with both scores, both throwers, and both
bag breakdowns. The button reads "Saving…".

**The round is optimistic.** It appears in the totals and the round history at
once, before the league has answered. The grids do **not** clear yet: they are
disabled while the save is in flight and cleared only once it succeeds.

**One press is one round.** A second press in the same moment, before the button
has greyed out, does nothing, with or without a signal. After a refused save the
button works again as soon as the round log is read again, and after five seconds
at the latest. Only after "already saved" does it wait for the log itself: until that
round is in it, the next one would get the same number and be refused too. (Until
2026-12-29 two very fast presses sent two requests, and held
two rounds with no signal. The league kept one row.)

On success the round is confirmed, the grids clear, the whole match is
re-fetched, and the other scorer's screen receives the round over the realtime
connection.

**One line under Save Round says where the round is**: on this phone only, being
sent, not saved, held with no signal, or **"Round 4 saved to the league."** It is
the last thing in the panel and keeps its space when it is empty, so the buttons
above it never move. "Saved to the league" stays until the next tap, save or undo.
It does not depend on the realtime channel: it shows the same whether live updates
are on or off. (Until 2026-12-28 a green "Round 4 saved" came and went under the
panel for about three seconds.)

**The round that wins the game takes the panel away**, and the line with it. Then
a green "Round 9 saved" shows under the win banner for about three seconds, and a
round still held shows there as "Offline — 1 round waiting to sync. Keep this page
open."

On failure the optimistic round is removed, the totals go back, and a toast
explains. **The scorer's tapped numbers stay on screen**, still selected, so the
round is saved by pressing Save Round again rather than re-entered from memory.
Nothing is queued for a failure that the league answered: the retry is the
scorer's to make.

**A round pressed with no connection is different.** It is not a failure and
raises no toast: the round is held, shown in the log, and sent by itself when
the signal returns. The grids clear so the next round can be entered, and the line
under Save Round reads **"No signal. 1 round held, not sent. Keep this page
open."** It does not say saved, because it has not been. Before the first round is
held, the line reads **"No signal. Press Save Round anyway: it sends when the
signal is back. Keep this page open."** When the signal returns the line ends as
saved or not saved. With several rounds held, it speaks for the last one, and a
toast tells of any that is refused. A spectator, who has no rounds to send, does
not see the line.
The held round is in memory, so while any round waits or
is still sending, reloading or closing the tab on the live-scoring screen raises
the browser's own leave warning. Links and Back inside the app are not blocked: they do not lose a
held round. On another app page a reload gives no warning, but held rounds still
send when the signal returns if the tab stays open. The warning is not reliable
on iPhone Safari.

**If a held round is refused when it is finally sent**, the round drops out of
the log and the round number comes back to it. The grids are empty — they were
cleared when it was held — but **the taps are still on the phone**, so a reload
hands them back for one more press. A red toast gives the reason, and the line
under Save Round reads "Round 4 did not save. Enter it again." If it was
refused because the other scorer had already filed that round, the round number
moves on again as the scoreboard catches up, and the taps on the phone are let
go of at that point — they are stale.

One failure is treated specially. If the other scorer saved the same round number
first (or this phone saves again a round whose first save went through but whose
reply was lost), the message is not an error but a plain toast: **"This round
was already saved. Check the scoreboard."** (2026-12-20; before, it read "Round
already recorded — Another scorer saved this round first — refreshing the
scoreboard."). The round already saved stands, this screen catches up, and the
grids **do** clear — that round is recorded, so the tapped numbers are stale.

Three rules are checked before the write is accepted, each with its own message:

- The score must be one of the valid ones — "Round scores must be 0-12 (11 is not
  possible in cornhole)".
- The bag breakdown must match the score, for each side — "Bag breakdown does not
  match the round score".

None of these should be reachable from the grids, which only offer valid
combinations. They exist because the league checks the data rather than trusting
the screen.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                           | Changed while editing                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| The user's role      | A scorer sees the thrower bar and the grids. Anyone else sees only the scoreboard and the round history, updating as rounds arrive.                                      | Losing the right to score leaves the controls on screen until the screen refetches; the save then fails.                  |
| The record's state   | The round number comes from the rounds already saved. A game that has just been won shows the win banner instead of the grids.                                           | If the other scorer's round wins the game, the grids are replaced by the banner mid-entry and the tapped scores are lost. |
| The season's state   | No effect.                                                                                                                                                               | No effect.                                                                                                                |
| Viewport             | Built for a phone: the grids are large tap targets, the save button is 48 pixels high and full width, and the page has deep bottom padding so the button clears a thumb. | No effect.                                                                                                                |
| Keys the app honours | Every number is a button and reachable by Tab. There is no keyboard shortcut and no way to type a score.                                                                 | No shortcuts. Enter on a focused number taps it.                                                                          |

Overriding the thrower is the one variant that can be changed mid-round and it
applies to the coming round only.

## Cancel and interrupt

| Event                                                       | Before the first edit                                                               | While editing or submitting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | Nothing to cancel.                                                                  | **There is no way to clear the grids.** No Cancel, no Escape handler, no clear button. A wrong tap is corrected by tapping the right number instead; a fully wrong round is corrected after saving, by undoing it.                                                                                                                                                                                                                                                                                                                                                      |
| In-app navigation away, or switching tab within the page    | Nothing lost.                                                                       | **The tapped scores are lost.** A save already sent still lands, and the round appears when the scorer returns.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Browser back or forward                                     | Nothing lost.                                                                       | As above.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Reload, or the tab closed                                   | The round input returns at the right round number, with any taps kept on the phone. | **The tapped scores come back** if the round number has not moved. A sent save may have landed; the round history after reloading says which. A round that was only _held_ for a missing signal is not resent — its taps come back instead, for one more press. While a round is held or still sending, the browser first raises its own leave warning (not reliable on iPhone Safari).                                                                                                                                                                                 |
| Network lost mid-request                                    | The match will not load.                                                            | The save fails, the optimistic round rolls back, and a red toast gives the reason. **The tapped numbers stay selected.** The scorer presses Save Round again once the signal returns.                                                                                                                                                                                                                                                                                                                                                                                   |
| Network already lost when Save Round is pressed             | The match will not load.                                                            | The round is **held, not failed**: it shows in the log, the grids clear, and a line reads "No signal. 1 round held, not sent. Keep this page open." It is sent on reconnect with nothing pressed.                                                                                                                                                                                                                                                                                                                                                                       |
| The request fails or times out                              | Not applicable.                                                                     | As above. The scorer retries rather than re-entering the round.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| The session expires                                         | Watching still works.                                                               | The save fails with the league's refusal as the message.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| The same record changed in another tab, or by another user  | The round number and thrower advance as the other scorer's rounds arrive.           | **The expected case.** The other scorer's round arrives and the totals move. The round number under the scorer's fingers advances, so any scores already tapped are dropped and a toast says so — **"The round number moved — Round 6 is now next, so your tapped scores were cleared."** This stops a kept score being filed under the wrong round. The message is only for a round taken by somebody else: the scorer's own save moves the round number too, and that never announces anything. If both save the same number, one wins and the other is told plainly. |
| Browser autofill or a password manager writes into the form | No effect; there are no text fields.                                                | No effect.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| The window loses focus                                      | No effect.                                                                          | No effect on a part-entered round.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

After an interrupt the scorer's screen is rebuilt from the saved rounds, which
are always right. What is lost is only ever the round being typed.

## Interactions with other systems

**Permissions and roles.** Only a scorer sees the input. See
[`start-a-live-match.md`](start-a-live-match.md#who-may-score).

**Season scoping.** None. A round belongs to a game, not to a season.

**Validation and error display.** The grids make an invalid score impossible to
tap. The league checks anyway and its messages are passed through in full.

**Unsaved changes.** A part-entered round is kept on the phone as it is tapped,
keyed to the game and the round number, and comes back on the next visit. It is
dropped once the round is recorded, and when the round moves on under the
scorer. A copy older than twelve hours is not offered.

A round filed with no signal keeps its copy until it reaches the league, and the
round number moves on the moment it is held — so the scorer is tapping the next
round while the last one is still waiting. Each round has its own copy, so those
taps do not land on the held round's. If only one of several held rounds can be
handed back after a reload, it is the round the scorer is put back on.

**Optimistic updates and rollback.** Rounds are the app's clearest optimistic
write: shown at once, rolled back on failure, with the failure explained. See
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Realtime.** Rounds arrive from the other scorer as they are saved.

**Offline.** A round pressed with no signal is held and sent on reconnect, and
the taps are kept on the phone. The held round is in memory, so closing the tab
loses the send — not the taps, which come back for one more press. Starting a
game, ending one and saving the official result are not queued.

**Toasts and notifications.** A failure raises a red toast with the real reason. A
duplicate raises a plain one. The app shows up to three toasts at a time, so a
scorer who fails twice quickly sees both messages; see
[`foundations/messages-to-the-user.md`](../foundations/messages-to-the-user.md).

**URL state.** Nothing about a round is in the URL.

**On a phone.** This is the screen the phone-first design exists for. The team name
above each score grid is whole and wraps (since 2026-12-30). So are the names in the header,
under the big totals, over the throwers and in each round history row, where the "+N" always
stays on screen (before, they ended in "…", and two teams that start with the same words read
the same). On a phone the throwers and the bags of a round stand on the line under it. With large text the two teams stand one under the other in the header, the
scoreboard and the thrower bar. A player's name on a thrower button still ends in "…" when it
is too long. The thrower headings are 12 pixels. The
selected score button is blue-600 or red-600 with white text, about 5.3:1 and
4.8:1 in every theme (it was 3.8:1).

**Accessibility.** Every number is a real button. The round's result is announced
once, in full, when both sides have an answer ("_Team name_ plus 2", or "Wash, no
points"). It is a separate message from the line that says where the round is
saved. The grids clearing on a successful save is not announced either —
though the grids being cleared _because the round moved on_ does raise a toast.

**Side effects the user can notice.** None until the match is finalised. Rounds
feed per-player statistics only once the result is saved.

## Edge cases

- **A wash scores nothing** and is still recorded as a round, with its own row in
  the history and its own throwers.
- **11 is not on the grid.** A scorer looking for it will not find it, and
  nothing explains why except this document.
- **The bags question can be skipped by changing the score.** Tapping 6, then 5,
  clears the question — the answer was tied to the 6.
- **The grids clear on a confirmed save, not on the press.** A failed save
  leaves the numbers selected so the scorer can retry.
- **The round number can advance under the scorer** if the other scorer saves
  first. Any scores already tapped are dropped, because they belong to the round
  that was just recorded, and a toast names the round now being entered.
- Fixed 2026-11-10: **the net preview wrapped to a second line for a long team
  name**, so the grids moved down 20 pixels when both scores were tapped. It now
  stays on one line, and the grids do not move on the second tap (measured with
  fake data at 320 pixels).
- Fixed 2026-12-28: **player names that loaded late moved the grids.** Until they
  load, each thrower button says "Player", and two of those wrapped to two rows;
  short names then fitted in one row, so everything below jumped up 50 pixels. A
  team's two throwers now sit one above the other on a phone, side by side from
  480 pixels wide, and a long name is cut with "…" (measured with fake data at
  320, 360, 390 and 1280 pixels).
- Fixed 2026-12-28: **the header line moved the grids** 22 pixels at 360 pixels
  wide, when "Live updates: connecting · your scores still save" wrapped to two
  rows. The second half is gone; the line under Save Round says it better.
- Fixed 2026-12-28: **losing the signal moved the grids.** The site's own
  "You are offline" bar opens at the top of every page and pushed the score
  buttons down 97 pixels at 320 pixels wide. While a round is being entered that
  bar stays hidden: the line under Save Round says the same in its own space.
- **With very large text** the bag question scrolls inside its box instead of
  growing, and its heading keeps the first two lines of a long team name. The whole
  name stands just above it. The small dot of the last round has its own space over
  the number.
- **A round that wins the game keeps the panel on screen until the save
  settles.** The win banner and the disabled grids overlap for the length of the
  request, so a failure that rolls the round back does not take the tapped
  scores with it.
- **An override of the thrower survives only until the round is saved.**
- **A round saved with nobody named** does not break the rotation; the app looks
  further back.
- **A side with one player** always names that player, and the override offers
  only them.
- **Two players with the same name** are indistinguishable in the thrower bar.

## Open questions and verification

- ~~**A failed save loses the scorer's input.**~~ **Fixed** — see
  [B-05](../bug-triage.md#b-05-a-failed-round-save-throws-away-what-the-scorer-tapped).
  The grids now clear on success rather than on the press, so a failure at a
  venue with poor signal costs a second press rather than the round.
- ~~**Nothing marks that the round number changed under the scorer.**~~
  **Fixed** with B-05, because keeping the scores made it able to lose real
  work: a kept score could have been filed under the new round number. The
  selections are dropped when the round moves and a toast names the new round.
  Still worth checking by hand with two devices that the toast fires when the
  round arrives over the subscription rather than from a save.
- **A round the _other_ scorer wins on still hides the panel mid-entry.** If
  their round takes a side past 21, this screen's grids are replaced by the win
  banner and anything tapped is lost with nothing said. That game genuinely is
  won, so the round could not have been saved — but the silence is untested.
  See ROUND-27 in [`verification/live-scoring.md`](../verification/live-scoring.md).
- Not confirmed by hand: how fast the loop actually is on a phone, and whether
  the disable-while-saving is noticeable between rounds.
- Not confirmed by hand: whether the round's result above Save Round is easy to
  read at arm's length at the venue.
- Not confirmed by hand: how often a fast scorer loses a meant tap to the
  double-tap rule.
- Not confirmed by hand: score entry on two real phones at a real match (ROUND-38).
- Not confirmed by hand: whether the bags question is understood by scorers, or
  whether it is answered at random to get past it.
- Not confirmed by hand: what the round history shows for a round with no
  throwers named.

Verified against `717rec` commit `ea5c8f4`, and amended alongside the code for
UX audit items W5 and W6 (the offline banner, the page-download recovery screen,
and the live-scoring round queue). Those passages were written from the change
and its tests, not from a fresh pass over the running app.
The position of the saved and offline lines, the hidden offline line for
spectators, the long-name layout and the score button colours came in the Wave 2
phone polish (2026-11-09). They were measured in headless Chromium with fake data
at 320, 390 and 1280 pixels and are pinned by tests.
The one-line net preview came in the Wave 5 phone polish (2026-11-10), measured
the same way at 320 pixels and pinned by a test.
The bag question in the same box, the double-tap guard and the line under Save
Round came on 2026-12-28. Doug chose to give them to everyone at once, without a
test version first. They were measured in headless Chromium with fake data at 320,
360, 390 and 1280 pixels and are pinned by `e2e/score-entry.spec.ts`. The result
beside Save Round and the exact edges of the double-tap rule (0.6 seconds, 24
pixels) were added to the same test later that day.
The whole names above the grids and in the result came on 2026-12-30. They were
measured the same way at 320 and 390 pixels with 100, 150 and 200% text, and are pinned
by `e2e/large-text.spec.ts`.
