# Correcting a match that has already been scored

## Summary

A match that has been live-scored and finalised is read-only to everybody,
scorers included. This document owns the things an admin can still do to it:
**reopen** the official result, **resubmit** a different one, and **reverse** it
altogether. It also owns **Live Corrections**, the admin panel that edits the
rounds and games underneath a match, and now carries the one control that makes
the official result follow them.

| Action                                               | Where                                                 | What it moves                                                                                                     |
| ---------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Edit a round, delete a round, change a game's winner | `/admin` → **Live Corrections**                       | Rounds and games only. Never the official result.                                                                 |
| **Reopen & re-save result**                          | `/admin` → **Live Corrections**, on a finalised match | Reverses the recorded result and both teams' records, then works the result out again from the games and saves it |
| Reopen the match                                     | `/matches/:matchId/live`, admin only                  | Clears the result and reverses both teams' records                                                                |
| Resubmit a result                                    | `/admin` → **Scores**                                 | Reverses the old result and applies a new one                                                                     |
| Reverse and remove                                   | `/admin` → **Scores**, the bin on a row               | Deletes the match and reverses its statistics                                                                     |

An archived season is **read-only here**. Its matches are still listed and still
readable; none of the editing controls appears, and the service refuses the write
even if one were reached. See [Season scoping](#interactions-with-other-systems).

Correcting a round _before_ the result is saved is a different job and belongs to
the scorers; see [`live-scoring/correct-a-round.md`](../live-scoring/correct-a-round.md).

## The simple case

A team reports that game 2 was recorded 21–18 when it was 21–15. The admin opens
`/admin` and picks **Live Corrections**. It opens on the season being played and
on the most recent night with live-scored matches, so the column of cards is
tonight's work: team names, the night, and a line reading "3 games · 41 rounds ·
final". Two pickers above it — Season and Night — widen the view when the match
is older.

They press the match. The panel on the right lists each game with its running
totals and its winner, and under each game every round with its score and two
icon buttons.

Because the match is finalised, an amber warning sits at the top:

> This match is **finalized**. Edits here will change round/game data
> immediately, but the official result & standings won't update until you reopen
> the match from the live view and re-finalize it.

The admin presses the pencil on round 9. A dialog opens with both sides' score,
bag breakdown, and thrower. They change one score from 6 to 3, fix the bag
counts to match, and press **Save changes**. A toast says "Round updated" and
the game totals redraw.

The standings have not moved yet. Under the warning is **Reopen & re-save
result**. Pressing it asks first — it reverses the recorded result and both
teams' records before working the result out again — and confirming does the
whole job in one go. One toast reports the final game score and that the
standings are updated.

Until that press, the match disagrees with itself, and the **Matches that
disagree with their rounds** card on the admin dashboard names it.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> browsing : opens on the active season, most recent night
    browsing --> browsing : change the season or night filter
    browsing --> selected : press a match
    selected --> editing_round : press the pencil on a round
    editing_round --> selected : Cancel or Escape (nothing written)
    editing_round --> selected : Save changes (commit — totals recompute)
    selected --> confirming_delete : press the bin on a round
    confirming_delete --> selected : Keep round
    confirming_delete --> selected : Delete round (commit — the round is gone)
    selected --> choosing_winner : press Change winner on a completed game
    choosing_winner --> selected : Cancel or Escape
    choosing_winner --> selected : Set winner (commit — the game winner changes)
    selected --> confirming_resave : press Reopen & re-save result
    confirming_resave --> selected : Leave it alone
    confirming_resave --> selected : Reopen & re-save (commit — the result follows the games)
    selected --> browsing : press Clear selection / Back to list
```

### Arrive

The section names itself "Live Score Corrections" and explains itself in one
line: "Fix wrong round scores, bag breakdowns, throwers, or the winner of a
completed game. Only matches scored live are listed here."

**Only live-scored matches are listed.** A match resulted through the Scores
tool, or through a player's score report, has no games and no rounds and never
appears here. There is nothing this panel can do for it.

**Two pickers, both defaulted to tonight's work.** The season picker defaults to
the **active season**, falling back to "All seasons" when the league has no
active season. The night picker defaults to the **most recent night on or before
today** that has live-scored matches, falling back to the earliest future night.
Its options are the nights present in the loaded list, so the default can never
land on a night with nothing on it. "All seasons" and "All nights" are both still
one tap away.

Nights are read in league time. A match stored at 00:00 UTC is the evening
before in league time, and that is the night it is filed under — so the picker
and the cards say the same day wherever the browser is.

Archived seasons are listed in the season picker and named as such — "Winter 1
(archived — read-only)" — and every card belonging to one ends its counts line
with "archived, read-only", because "All seasons" mixes them in without anyone
choosing them.

While the list loads, "Loading live-scored matches…". If it fails, "Failed to
load matches." in red. If the season holds nothing, "No live-scored matches in
this season." — or "No live-scored matches yet." under "All seasons". If a night
is what emptied it, "No live-scored matches on that night. Choose another night,
or “All nights”."

The right-hand side starts as a dashed box reading "Select a match to view and
correct its rounds."

Nothing is written by arriving.

### Leave without changing anything

Nothing is recorded. The selected match is held in the page, so leaving the
section clears the selection. Coming back starts at the active season and the
most recent night, with nothing selected.

### Begin editing

Choosing a match loads it and draws one card per game: "Game 2 · _Team A_ 21 –
15 _Team B_", the winner named beside it, then each round as "Round 9" with its
score under it and a pencil and a bin on the right.

A **Change winner** button appears on the card header of every game whose status
is completed. A game still in progress does not offer it. When the header is too
narrow for the title and the button side by side, the button drops under the
title.

None of the three buttons writes anything on its own. Each opens a dialog.

**On an archived season there are no buttons at all.** A grey banner sits where
the amber one would, naming the season and saying that its rounds, its games and
the numbers derived from them stay as the league left them. Everything below is
still shown; nothing on it can be pressed.

### While editing

**Edit round** is the only real form here. Both sides get a Score, three bag
fields — In, On, Off — and a Thrower list holding that game's players plus
"Unassigned". It is checked live and the Save button stays dead until it passes:

| Rule                                                                      | Message                                          |
| ------------------------------------------------------------------------- | ------------------------------------------------ |
| A round score must be 0–10 or 12                                          | "_Team_ score is invalid"                        |
| Bag fields are all filled or all blank                                    | "_Team_: fill all bag fields or leave all blank" |
| Four bags per side, three points per bag in the hole and one on the board | "_Team_ bag breakdown doesn't add up"            |

11 is not a possible round score, which is why it is missing from the list.

**Emptying all three bag fields clears the stored breakdown**, rather than
leaving the old numbers behind. That is how a breakdown recorded by mistake is
taken off a round: blank all three and save. It used to save without complaint
and change nothing, and correcting the score at the same time failed outright,
because the old breakdown no longer matched the new score.

The dialog loads the round's stored values when it opens and **does not reload
them if the round changes underneath**, so a half-finished correction is not
wiped by a background refresh.

**On a phone, Edit round is a bottom sheet** (below 768 pixels wide). A swipe
down closes it only while nothing is typed and nothing is saving. Once a field
has changed, a swipe down, a tap outside the sheet and Escape do nothing; only
Cancel closes it, and Cancel asks first. A swipe cannot ask, so it must not throw
a typed correction away. The sheet does not put focus in the first box, so the
phone keyboard does not open by itself. From 768 pixels up it is the same
centred dialog as before.

**Delete round** asks first: "Delete round _N_? This removes round _N_ from game
_M_. The game totals shown here recompute at once, but the game's stored winner
does not: if deleting this round changes who won, use 'Change winner' above to
fix it. On a finalized match, finish with 'Reopen & re-save result' so the
official result follows." The choices are "Keep round" and "Delete round". The
dialog is telling the truth: **deleting a round does not re-decide the game.**

**Change winner** offers the two teams, pre-set to the current winner, and
states the totals so the admin can see which one the score supports. Its
description says what it does and does not reach: "This changes the game only. On
a finalized match, finish with 'Reopen & re-save result' so the official result
follows."

**An amber warning appears while the rounds do not support the team selected**,
and follows the selection as it changes. It reads either "The rounds give this
game to _the other team_" or, when the rounds reach no winner at all, "The rounds
do not decide this game. No side has reached 21 with a lead of 2." It then says
the change is still allowed and that League Night Status will list the match
under "Matches that disagree with their rounds" until the two agree. **It does
not block Set winner** — setting the winner first and fixing the rounds after is
a real way to work.

### Submit

None of the three writes is optimistic. Each waits and the button reads
"Saving…" or "Deleting…". The Save changes and Set winner dialogs close only on
success. **The Delete round dialog closes on the click, whether the delete works
or not** (it is a Radix alert dialog, and its Delete button closes it). On a
failure the red toast "Could not delete round" gives the reason and the screen
refreshes.

| Action           | On success                                        | On failure                                                      |
| ---------------- | ------------------------------------------------- | --------------------------------------------------------------- |
| Save changes     | Toast "Round updated"                             | Red toast "Could not update round" with the league's own reason |
| Delete round     | Toast "Round deleted"                             | Red toast "Could not delete round" with the reason              |
| Set winner       | Toast "Game winner updated"                       | Red toast "Could not change game winner" with the reason        |
| Reopen & re-save | Toast "Result re-saved" with the final game score | Red toast "Could not re-save the result" with the reason        |

These failure toasts are unusual in this app: they carry the real reason rather
than a fixed sentence. **A delete that removes nothing counts as a failure:** if
the round is already gone, or the database refuses the delete, the red toast
reads "Nothing was deleted. This round may already be gone, or your admin access
may have changed. Refresh the page and try again." It no longer says "Round
deleted".

After each one the match is re-read and the totals redraw. **If the match is
finalised, every match-level number is re-read too** — standings, records,
rankings — even though this write did not change any of them.

### Reopening, resubmitting, and reversing

**Reopen & re-save result** is in this panel, on a finalised match whose season
is not archived. It sits under the amber warning. It asks first — "Reopen and
re-save this result?" — because it reverses the recorded result and both teams'
records before working the result out again from the games above. The choices are
"Leave it alone" and "Reopen & re-save". Standings move twice and end up matching
the games. One toast reports the outcome, not two.

**If the second half is refused** — the games no longer decide a winner, say —
the old result is already reversed and the match is left open. The toast says so:
"The old result was reversed, but the new one could not be saved: _reason_ The
match is open now — fix the games, then save the result again." Nothing is
hidden and nothing claims success. If the _reopen_ itself is refused, nothing was
touched and the message does not suggest otherwise.

**If there was nothing to reverse** — the match was already open — the message
says that instead: "The match was already open, and the result could not be
saved: _reason_ Nothing was reversed — fix the games, then save the result
again." The two cases are never worded the same way, because an admin told the
records moved will go looking for a standings change that did not happen.

**A match that ended in a tie reopens like any other.** A tie is stored as
completed with no winner, so it shows the amber warning and offers the button.
Reopening one clears the completion and the confirmed-tie stamp and leaves the
games in place. It moves no team records, because marking a tie already took
the win and the loss away — there is nothing left to reverse.

**Reopening alone** is still the admin-only "Reopen match (admin)" button at the
foot of the live review screen, and it is owned by
[`live-scoring/finish-the-match.md`](../live-scoring/finish-the-match.md). It
asks first, clears the winner and the completion, **reverses both teams'
records**, and keeps the games and rounds so they can be corrected and saved
again. Standings move immediately. If there was no result to reverse it says
"Nothing to reopen".

**Resubmitting** is the Scores tool, and needs no reopening first: choosing a
different result there reverses the old one and applies the new one in one
transaction. It asks nothing. See
[`enter-scores-in-bulk.md`](enter-scores-in-bulk.md).

**Reversing** completely means deleting the match, again from the Scores tool.
That asks first, and reverses the statistics as it deletes.

**Nothing reconciles the two automatically.** A match can still carry rounds that
add up to one score and an official result that says another — deleting a round
does not re-decide the game, and changing a game's winner does not re-decide the
match. What has changed is that the state is no longer silent: the **Matches that
disagree with their rounds** card on `/admin` → **League Night Status** lists
every such match in the active season, and **Reopen & re-save result** clears one
in a single press. See [`site-settings.md`](site-settings.md).

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Changed while editing                                                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The user's role      | Admin only, by the guard on `/admin`. Reopening a match likewise needs admin; **reopening a single game does not** — any scorer can do that from the live page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Losing admin leaves the panel on screen; the writes then fail with the league's refusal as the message.                                                            |
| The record's state   | A finalised match shows the amber warning, offers **Reopen & re-save result**, and refreshes standings after each edit. An unfinalised one does none of the three. Only a completed game offers Change winner.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | A match finalised elsewhere while the panel is open does not show the warning until the panel is re-read.                                                          |
| The season's state   | An **archived** season is read-only: a grey banner replaces the amber one, and the pencil, the bin, **Change winner** and **Reopen & re-save result** are all absent. The service refuses the write as well, naming the season.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Read from **the open match's own season**, not from the filter, so a match selected under one filter keeps the right answer after the filter changes.              |
| Viewport             | From 768 pixels wide the list (at most 320 pixels wide) sits beside the panel; below that it stacks above it. On a tablet the open admin sidebar takes 240 pixels of that width, so the panel is narrow there, and a score such as 3 – 0 stays on one line instead of breaking after the dash (before, 14 of 23 round rows split at 768 to 940 pixels wide). Below 768 pixels, selecting a match scrolls to the panel and the clear button reads "Back to list" with a left arrow; at or above it there is no scroll and the button reads "Clear selection". On a phone Edit round is a bottom sheet (since 2026-11-10; see While editing). Change winner and Delete round stay centred boxes with a 16-pixel gap each side, never taller than the screen minus 32 pixels. Before the 2026-11-09 phone polish all three were full-width, and Edit round ran 14 pixels off the top and the bottom of a 640-pixel-tall phone (measured in headless Chromium with fake data). On a narrow game card the Change winner button drops under the game title; before 2026-11-10 it was squeezed to 54 to 64 pixels and its words ran over the title and past the card. | No effect.                                                                                                                                                         |
| Keys the app honours | All three dialogs are proper dialogs: Escape closes, Tab is trapped, focus returns to the trigger.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Escape is the same as Cancel or "Keep round" and never writes. On a phone, Escape does nothing in the Edit round sheet once a field has changed or while it saves. |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                               | While editing or submitting                                                                                                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | Nothing to cancel. "Clear selection" — "Back to list" on a phone — empties the right-hand panel. It appears at the top of the panel only while a match is selected. | The edit-round dialog **asks first** when a field has been changed; the other two close straight away. Nothing is written either way, and neither can stop a save already sent.       |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                                                    | Switching dashboard section **asks first** while the edit-round dialog holds changes, then loses them. A save already sent still lands; the admin never sees the toast.               |
| Browser back or forward                                     | As above.                                                                                                                                                           | **Asks first** now, the same question a section switch asks; see [`the-admin-dashboard.md`](the-admin-dashboard.md).                                                                  |
| Reload, or the tab closed                                   | The panel returns with no match selected.                                                                                                                           | An unsaved edit is gone. A sent write may have landed; the round list after reloading says which.                                                                                     |
| Network lost mid-request                                    | The list fails with "Failed to load matches."                                                                                                                       | The write fails and its red toast carries the reason. Nothing is queued and the dialog stays open with the input intact.                                                              |
| The request fails or times out                              | As above.                                                                                                                                                           | As above. The admin can press Save again without retyping.                                                                                                                            |
| The session expires                                         | The list will not load.                                                                                                                                             | The write is refused and the refusal is shown as the toast's description.                                                                                                             |
| The same record changed in another tab, or by another user  | No effect. **This panel opens no realtime connection**, so it shows what it read.                                                                                   | If the round being edited is deleted elsewhere, the dialog closes itself as soon as the panel next re-reads the match — which, with no realtime, is after the admin's own next write. |
| Browser autofill or a password manager writes into the form | No effect. The round fields are numeric and unnamed.                                                                                                                | No effect.                                                                                                                                                                            |
| The window loses focus                                      | No effect.                                                                                                                                                          | No effect. Nothing refetches on focus here.                                                                                                                                           |

After an interrupt the round list is the record. What it shows is what is
stored; whether the official result agrees is a separate question the screen
does not answer.

## Interactions with other systems

**Permissions and roles.** Admin only, and enforced independently by the
database on the round and game tables. See
[`foundations/accounts-and-roles.md`](../foundations/accounts-and-roles.md).

**Season scoping.** The season picker is a filter over the list. The guard is
separate and sits on the match: an archived season's rounds are shown and cannot
be changed. This is the same freeze
[`foundations/seasons.md`](../foundations/seasons.md) describes for computed
numbers, now covering the rows those numbers come from.

In practice an archived season holds few matches here at all: archiving moves a
season's finished matches to the archive table and deletes them, so what is left
is its unfinished ones. Those are exactly the matches the **Live results to
confirm** card refuses to offer, because confirming one would add an old result to
the current season's standings.

**Validation and error display.** Round rules are checked live in the dialog and
again in the service before the write. Failures are toasts carrying the league's
real message.

**Unsaved changes.** The edit-round dialog is guarded: Cancel, Escape and a tap
outside all ask "This round has changes that are not saved. Close and lose them?"
once a field has been changed. On a phone only Cancel can close the sheet then,
and it asks the same question. Saving closes without asking, and a fresh copy of
the same round arriving from the server does not count as a change. The other two
dialogs hold nothing to lose. Browser Back asks the same question; see
[`the-admin-dashboard.md`](the-admin-dashboard.md).

**Optimistic updates and rollback.** None. Every write waits.

**Realtime.** None on this panel, despite what the totals imply. Only
`/matches/:matchId/live` subscribes; see
[`live-scoring/start-a-live-match.md`](../live-scoring/start-a-live-match.md).

**Offline.** Nothing loads and nothing saves.

**Toasts and notifications.** One toast per action, and the failure toasts are
specific. Nothing is sent to the teams whose match was corrected.

**URL state.** The section's address is `/admin/live-corrections`. Neither the
selected season nor the selected match is in it, so the section can be handed to
another admin as a link but a particular correction cannot.

**On a phone.** The layout stacks: the list first, the panel under it. Pressing a
match scrolls the panel into view, and a **← Back to list** button at the top of
the panel clears the selection and scrolls back up. Neither happens on a wide
screen, where the panel is already beside the list and the same button reads
"Clear selection". Edit round opens as a bottom sheet; see While editing. Its
eight numeric fields in a four-column grid are cramped.

The Season and Night pickers stack on a phone, each with its label above a
full-width select 44 pixels high. From 768 pixels wide they sit side by side. A
round's pencil and bin buttons are 44 pixels wide with an 8-pixel gap between
them.

**Accessibility.** Each round's buttons are labelled "Edit round _N_" and
"Delete round _N_". The delete confirmation is a proper alert dialog. The
validation message is announced. The amber finalised warning is plain text and
is not announced.

**Side effects the user can notice.** Editing rounds changes what the live
review screen, the recap, and the per-player statistics show for that match.
Reopening, resubmitting, and deleting each move standings, records, badges, and
power scores. (A delete re-checks the badges of both teams once migration
`20261211120000` is hand-applied, `docs/OPERATIONS.md` §6k; until then it moves
the rest and leaves badges as they were.) **Editing a round on a finalised match
moves none of them**, so the two disagree until someone re-saves — which the
admin dashboard now lists and **Reopen & re-save result** now does in one press.

## Edge cases

- **The panel's edits and the official result are still independent.** Fixing a
  round on a finalised match leaves the standings wrong until someone re-saves.
  Nothing enforces it — but **Reopen & re-save result** is one press, and the
  admin dashboard lists every match left in that state.
- **Deleting a round does not re-decide the game**, and changing a game's winner
  does not re-decide the match. Both still have to be done by hand, in order,
  before the result is re-saved.
- **Deleting the last round of a completed game leaves it completed, with a
  winner and no rounds.** Nothing clears the game. The dashboard card reports it
  as its own kind of disagreement.
- **Re-saving can leave a match with no result.** If the games no longer decide a
  winner, the old result is reversed and the new one is refused. The toast says
  so; the match is then open, and `/schedule` shows it as an upcoming fixture
  again until the games are fixed and the result saved.
- **An archived season is read-only.** Its rounds are visible and unchangeable,
  in the panel and in the service beneath it.
- **Changing a game winner rewrites the game's stored score** to the totals the
  rounds produce, which may not be what the recorded result assumed. Because it
  writes those totals, a winner the rounds do not support leaves no stored-score
  disagreement behind it — only the winner itself disagrees, which the amber
  warning says before the press and the dashboard card reports after it.
- **Only live-scored matches appear.** A match resulted in bulk has no rounds to
  correct, so the only correction available is re-scoring or deleting it.
- **Changing the season clears the night and the selection**, because both
  belong to the season they were picked in. Changing the _night_ keeps the
  selection, so the panel can show a match the list beside it no longer contains.
  Whether it is read-only is read from that match's own season, so the answer
  stays right.
- **A match with no date belongs to no night** and is only listed under "All
  nights".
- **The empty state names what emptied it** — the season, or the night — rather
  than saying nothing was ever scored.
- **No screen shows that a correction happened, but the database records it
  (from migration `20261120130000`, once it is hand-applied).** Every round
  undo, round edit or delete, game reopen, winner change on a finished game and
  game delete writes one row to `security_audit_log` with who did it (a scorer's
  undo too), when, and the whole row before and after. It is read with SQL only
  ([`OPERATIONS.md` section 6h](../../OPERATIONS.md#6h-who-changed-a-live-score-the-live-scoring-audit-trail)).
  Entering rounds and finishing a game are not logged. A round or game change
  made in the SQL Editor is not logged, and neither is reopening a match or
  saving it as finished. Deleting a match has its own log (migration
  `20261121120000`, hand-applied by Doug on 2026-11-21): one `match_delete` row with who deleted
  it and the match row, but not its games and rounds. The dashboard card shows
  the _state_, not the history: once a match is re-saved it drops off the list
  and nothing on screen says it was ever corrected.
- **Reopening a match needs admin; reopening a game does not.** The two look
  alike and differ completely in reach.

## Open questions and verification

- Resolved: **a finalised match could be edited into disagreeing with itself,
  with no follow-up.** It was treated as a bug
  ([B-19](../bug-triage.md#b-19-live-corrections-can-leave-a-match-disagreeing-with-itself)).
  A dashboard card now lists every match in the active season whose result and
  rounds disagree, and **Reopen & re-save result** fixes one in a press. The
  result is still not re-decided automatically — that was the deliberate choice,
  because a round delete would otherwise move both teams' records in the middle
  of a multi-step correction.
- Resolved: **archived seasons were editable here.** It was treated as a bug
  ([B-20](../bug-triage.md#b-20-archived-seasons-are-editable-through-live-corrections)).
  They are now read-only, in the panel and in the service.
- Resolved: whether deleting the last round of a completed game leaves the game
  completed with a winner and no rounds. **It does**, and that is now one of the
  five disagreements the dashboard card reports.
- **The panel claims realtime it does not have.** It opens no channel, so a
  second admin's changes are invisible until this admin writes something.
- **The dashboard card is scoped to the active season**, so a disagreement in any
  other season is not listed. That follows from the fix being a re-save, which
  must never run on an old season. Whether the league wants a read-only report
  covering every season is open.
- Not confirmed by hand: whether the match list's game and round counts are
  correct when a season filter is applied.
- Not confirmed by hand: what the live review screen shows after a round is
  edited but the result is not re-saved.
- Not confirmed by hand: whether reopening a match that was resulted in bulk,
  rather than live-scored, behaves the same way.
- Assumption: the database refuses these writes for anyone who is not an admin.
  The service says so in a comment; it was not observed.

Verified against `717rec` commit `ea5c8f4`, except the pickers and round buttons
described under "On a phone", which were changed after that commit (the admin
phone polish).
The tablet score-text fix (commits `d96c454` to `0ca8b0f`) changed the Viewport row above after that commit: a score such as 3 – 0 now stays on one line in the round rows and the game title. It was measured in a real browser against fake data, not on a real phone or tablet.
The Edit round bottom sheet and the Change winner wrap came in the Wave 3 phone polish (2026-11-10). They were measured in headless Chromium with fake data at 320, 390 and 1280 pixels: a typed sheet stayed open after a scripted touch swipe, Cancel asked first, an untouched sheet closed on a swipe, and the page still scrolled after a save. A tap outside the typed sheet and Escape on a phone were read from the code, not tried.
