# Reading a bracket

## Summary

A bracket is the playoff tree for one division: a grid of match cards where the
winner of one feeds the next, drawn left to right, round by round. This document
describes what is on the screen once a bracket is open, what every part of a
match card means, and what the empty slots say before a team reaches them.

The drawing is done by an external library, not by 717rec. The league's own
rules — best of three, first to 21, win by two — do not appear here at all. What
the bracket shows is a _match_ score in games, and the shape of the tree comes
from the library's rules about seeding and byes rather than the league's.

Opening a bracket is owned by
[`the-playoffs-page.md`](the-playoffs-page.md). The objects a bracket is made of
are defined in
[`foundations/league-objects.md`](../foundations/league-objects.md).

## The simple case

A player presses a bracket row. The Playoffs page shows its own "Loading
bracket..." spinner (see [`the-playoffs-page.md`](the-playoffs-page.md)) until the
bracket's data has arrived, and then the bracket appears inside a card. The code
holds a four-step progress bar for this wait ("Loading bracket info...",
"Fetching stage & participants...", "Loading matches...", "Fetching team
details..."). The Playoffs page never shows it, because it draws the card only after
the data is in; see [Open questions](#open-questions-and-verification).

The card's header names the bracket (a name stored as "Rec Fall2026" reads "Rec
Fall 2026"; the admin dialogs show the stored name), its division, its format, and its state as a
tag: "Pending", "Live" or "Completed". It is a square ink tag (the paper look).

Under the header is the bracket itself. Columns run left to right, one per round,
each with a heading: "Winners Round 1", "Winners Semi-Final", "Winners Final",
then "Losers Round 1" and so on, and finally "Grand Final". Each match is a small
card with two rows, one per team, each row showing the team's logo, its name and
its score in games. The winning row is marked.

A slot with nobody in it yet is not blank. It reads what will fill it: "Winner of
WB 1.1", "Loser of WB Semi 1". A slot that will never be filled reads "Bye".

When the bracket is finished, the result comes first; see
[A finished bracket](#a-finished-bracket). Below the drawing, a "Final Standings"
card lists every team in placement order with a trophy, a medal and an award
badge for the first three, and each team's match and game record. A
**Final standings** button beside the bracket's status jumps down to the card.
Opening a finished bracket throws no confetti: confetti fires once, on the
admin's screen, when the admin finalizes the season's playoffs.

**A finished bracket whose drawing is not complete is not drawn** (since
2026-12-26). In its place is one sentence, "The drawing of this bracket is not
complete.", and a **Results in History** link that opens that season on the
History page. The final standings stay below it. An admin sees
the same sentence above the drawing, because the drawing is the way into the
score editor. See [Edge cases](#edge-cases) for the rule.

### A finished bracket

A finished bracket opens with its result (since 2026-12-30; before, the drawing came
first and the champion stood under it). From the top:

1. "Final results", with the buttons **Full bracket** and **Final standings**. They jump down.
2. The bracket's name, small. It carries the division and the season.
3. "<Champion> take the title.", with the team's logo.
4. The match that decided it: "Beat Here for Fireball 2–1 in the grand final."
5. **Show another team**, a list of the teams by name.
6. "Match by match": the champion's matches, as in [One team's path](#one-teams-path).
7. The drawing, then the final standings.

**The page names a champion only when the bracket proves it.** There is one exception: an
old draw without any result for its final still names its stored champion (see
[Edge cases](#edge-cases)). In every other draw the last final that was
needed must have a stored winner, and that team must be the bracket's stored champion:

- A second grand final counts only when the team from the losers bracket won the first.
- A final with an empty place is a bye, so it proves nothing.
- A final won by forfeit is a win. The line then names the opponent and no score.
- A team that lost twice (once in single elimination) won no title.
- A champion whose team was removed keeps the name that the bracket stored.

When one of these draws does not pass, the page names no champion. One line says "The
result is under review." The drawing and the list of teams stay, and so do the final standings, as they
are stored.
This happens, for example, when an admin corrects the final and the standings are not
calculated again.

**Show another team** puts that team's matches first. The choice goes into the address in
place of the last one, so a copied link shows the same team and **Back** still leaves the
bracket. The page does not jump, and the list keeps the focus. The first choice, "The
champion", goes back to the champion's view.

A bracket that is not finished has none of this: its status and its drawing come first.

### One team's path

A link about one team can carry it (`?team=<team id>` beside the bracket, 2026-12-29). The
season card's **See the bracket** does, and so does **Show another team** on a finished
bracket. Then "<team>, match by match" stands above the bracket, also when the team is not
the champion: each match in the order the team played it, with the round, the opponent and the
result ("Won 2–0"). Games that disagree with the stored winner are left out, so it then says
"Won" alone. A match still to play says "To play". A bye and a second final that
nobody needed are left out. A **Full bracket** button jumps down to the drawing. On a
finished bracket a "Tournament Champion" panel then stands under the drawing. A team that
is not in the bracket gives the normal page. Opening another bracket, going back to the list
or changing the season takes the team out of the address.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : a bracket is chosen
    loading --> drawn : matches and participants arrived
    loading --> failed : a fetch failed
    loading --> unavailable : the bracket has no data to draw
    failed --> loading : press Try Again
    drawn --> drawn : a score arrives over realtime (redraw)
    drawn --> finished : the last match completes
    finished --> finished : the champion leads, Final Standings appear below
```

### Arrive

The bracket's own loader goes through four steps (20, 50, 75, 90, done) and can
show them as a percentage. It is the only progress bar in the app, and the Playoffs
page does not show it: the page draws the card only after the data is in, behind its
own "Loading bracket..." spinner. Everywhere else a wait is a spinner or a skeleton.

Two more things load quietly beside it. The bracket's participants are fetched so
seed numbers can be drawn, and — only when the bracket is completed — its final
standings.

The drawing itself waits for the browser's fonts to finish loading before it
runs, because the connector lines between matches are positioned from the drawn
text. A bracket therefore appears all at once rather than reflowing.

**Nothing is written by arriving**, and nothing about a bracket is personal: two
people looking at the same bracket see exactly the same thing.

### Leave without changing anything

Nothing is recorded. The drawing is thrown away and rebuilt from scratch next
time, from the data the app still holds. That data can be old, so the app reads
the bracket again: see Realtime below.

### Begin editing

For a visitor, a signed-out person or a signed-in player, the score pop-up is
**read-only**. Pressing a match card opens it, unless both slots are still empty
(that press is ignored). It shows the team names and their scores as plain text,
with no score boxes and no Save. The title is "Match Score", and the one button
is **Close**. A line under the scores says "Only admins can save scores. Sign in
as an admin to edit." While the app is still checking whether you are an admin,
that line is left out, so an admin never reads it. If the check failed, the line
reads "Could not check admin access." with a "Try again" button. There is still
no link out to the teams.

A match with one team opens a pop-up in the same words as the bracket (since
2026-12-24), with no score. The status buttons are hidden from everyone but an
admin.

- **A bye** has the title "Bye", then "<team> has a bye" and "No match to play.
  They go on to the next round." It used to say "Match Forfeit - BYE" and "wins by
  walkover".
- **A match that still waits for a team** has the title "Match" and "<team> is
  waiting for an opponent." It used to say that the team won.

An admin sees the same title and sentence. The score box, the status buttons and
Award Win under them are as before.

For an admin, pressing a match card opens the score editor — unless both slots
are still empty, in which case the press is ignored, because there is nothing yet
to score. The score editor is a centred pop-up on every screen size, a phone
included (Doug, 2026-11-10: it holds two score boxes, not a long form). Once a
score is typed that differs from the stored one, a tap outside the pop-up,
Escape or Cancel asks "This match has a score that is not saved. Close and lose
it?" first. Save never asks. Closing it throws the typed score away, so
opening the same match again shows the stored scores.

### While editing

The bracket redraws whenever the data changes: an admin saving a score, or a
realtime message arriving. It compares the new data with the old and skips the
redraw when nothing that shows has changed, so a burst of writes produces one
redraw rather than five.

The bracket is wider than the screen almost always. It scrolls sideways inside
its own card; the page behind it does not. Until it has been scrolled, a line
above it says **"Swipe to see later rounds →"** ("Swipe or scroll" on a wide
screen). It goes away for good after the first swipe and never appears when the
whole bracket already fits. (Until 2026-12-30 it stood under the drawing, on a
phone only.) The
scrolling box takes keyboard focus, so the arrow keys reach the later rounds
without a pointer, and it is named "Playoff Bracket: _title_. Scroll sideways to
see later rounds."

Team logos are marked decorative. The library builds those images itself and has
nowhere to put a description, and the team's name is printed beside every one, so
a screen reader reads the name and skips the picture.

### Submit

Not applicable. A player commits nothing here. Saving a playoff score is an admin
action, described in
[`admin/run-the-playoffs.md`](../admin/run-the-playoffs.md).

## What a match card shows

| Part                       | What it means                                                                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Two rows                   | The two sides of the match, top and bottom.                                                                                                                                                                                                      |
| A name                     | The team. Names come from the bracket's own participant list, so a team renamed after the bracket was built keeps its old name here.                                                                                                             |
| A logo                     | The team's image, if it has one.                                                                                                                                                                                                                 |
| A number before a name     | The team's seed. The first round gets its seed markers from the library; later rounds get a "#N" badge added afterwards, so a team's seed follows it through the bracket.                                                                        |
| A number after a name      | The team's score for that match, in **games won**, not points. A best-of-three final therefore reads 2–1, never 21–18.                                                                                                                           |
| A highlighted row          | The winner.                                                                                                                                                                                                                                      |
| "Winner of WB 1.1"         | The slot is empty and will be filled by the winner of that match. `WB` is the winners bracket, `LB` the losers bracket, and `1.1` is round one, match one.                                                                                       |
| "Loser of WB Semi 1"       | Same, for a slot in the losers bracket fed by a loss.                                                                                                                                                                                            |
| "Bye"                      | The slot will never be filled. The team facing it advances without playing. The card shows no score and no winner: a bye is not a win (since 2026-12-24).                                                                                        |
| The tooltip on a match tag | Point at the tag ("WB 1.1"): "Final" for a match with a result, "Bye" for a bye, "Not needed" for a grand final reset that a finished bracket did not need, and "Not played yet" for the rest. Until 2026-12-26 every tag said "Unknown status". |
| An empty slot with no text | Its feeder match is already finished, or the flow could not be worked out.                                                                                                                                                                       |

Round headings and the labels inside the cells use **two different naming
schemes**. The column heading says "Winners Final"; a hint pointing at that same
match says "Winner of WB Final". They are the same match.

## Byes, and why there are no play-ins

The number of teams in a bracket is rounded **up** to the next power of two, and
the gap is filled with byes. Eleven teams make a sixteen-slot bracket with five
byes; the byes go to the top five seeds, who skip round one.

**The current engine never draws a play-in.** A play-in — an extra match before
round one, used when the team count is not a power of two — exists in the data
model and in older brackets, but a bracket built today uses byes instead. The
viewer never draws a play-in now: an older bracket cannot be drawn at all (its
row on the list says so).

A bye slot and a to-be-decided slot look different and mean different things. A
bye says "Bye" and never changes. A to-be-decided slot names the match that will
fill it and changes when that match finishes. Conflating them is how a bracket
appears stuck.

## Modifiers

| Modifier              | Set at arrival                                                                                                                                                                                                                                                                                                                                                                 | Changed while editing                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| The user's role       | A visitor and a player get the same bracket, with a read-only score pop-up on each match card. An admin gets an editable score pop-up and a toolbar above the bracket: Repair Bracket, Rearrange Teams, Update Seeding, Edit Bracket, Delete, and — on a completed bracket missing its standings — Recalculate Standings. On a phone those six are behind a single **⋯** menu. | Admin granted or revoked elsewhere does not reach this card until it refetches.                                       |
| The record's state    | A completed bracket shows the Final Standings card and greys out Rearrange and Update Seeding. Those two buttons stay pressable on an in-progress bracket, but the dialog behind Update Seeding refuses to save once a single result has been entered — see [`glossary.md`](../glossary.md) on _bracket state_.                                                                | A bracket completing while it is open adds the standings card and announces "That's a wrap — Final standings are in." |
| The season's state    | No effect. A bracket is drawn the same way whatever season it belongs to, including an archived one.                                                                                                                                                                                                                                                                           | No effect.                                                                                                            |
| Viewport              | The bracket scrolls sideways in its own container at every width; it is never scaled down to fit. Below 768px the match cards narrow. The swipe hint appears above the drawing while the bracket overflows. On a phone the admin toolbar collapses from a row of buttons into one **⋯** menu.                                                                                  | No effect beyond re-flowing on rotation.                                                                              |
| Keys the page honours | Nothing is focused and there are no shortcuts. The bracket is drawn as plain elements, so Tab does not step through matches.                                                                                                                                                                                                                                                   | No shortcuts.                                                                                                         |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                   | While editing or submitting                                                                                                                                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | Closes a visitor's read-only score pop-up (the Close button does the same). Otherwise no effect.                                                                                                        | Closes an admin's score editor. If a typed score differs from the stored one, it asks first (a tap outside the pop-up does the same). It does not close the bracket.    |
| In-app navigation away, or switching tab within the page    | The drawing is discarded and both subscriptions close. Nothing is recorded.                                                                                                                             | An admin switching to the Teams tab keeps the bracket mounted but hidden; coming back shows it without reloading.                                                       |
| Browser back or forward                                     | Back removes `?bracket=<id>` and returns to the list.                                                                                                                                                   | Same. Nothing about the drawn bracket is in the history, so back never steps through rounds.                                                                            |
| Reload, or the tab closed                                   | The bracket in the address reloads from scratch, behind the "Loading bracket..." spinner.                                                                                                               | An admin's unsaved score in the editor is lost. Everything drawn is rebuilt from the database.                                                                          |
| Network lost mid-request                                    | The four-step load stops and the failure state appears with a "Try Again" button: "Failed to load bracket: _reason_" when a real reason is known, otherwise "Failed to load bracket. Please try again." | The realtime pill disappears and the bracket freezes at its last drawing. Nothing is queued.                                                                            |
| The request fails or times out                              | As above. The read is retried twice automatically before the failure is shown.                                                                                                                          | An admin's failed save is reported and rolled back; the bracket redraws from the server.                                                                                |
| The session expires                                         | No effect. Brackets are public to read.                                                                                                                                                                 | An admin keeps seeing the toolbar and the clickable cards; the next save fails.                                                                                         |
| The same record changed in another tab, or by another user  | Not applicable before arriving.                                                                                                                                                                         | **Expected.** A score entered anywhere arrives over realtime and the bracket redraws in place, with a toast. Winners advance into the next round as the redraw happens. |
| Browser autofill or a password manager writes into the form | No effect. There are no text fields in a bracket.                                                                                                                                                       | No effect except inside an admin's score editor.                                                                                                                        |
| The window loses focus                                      | No effect.                                                                                                                                                                                              | The subscription stays open. The bracket does not refetch when focus returns, so anything realtime missed stays missing until something else refetches.                 |

## Interactions with other systems

**Permissions and roles.** Reading is open to everyone. Every control on and
around a bracket is admin-only and hidden from everyone else. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** A bracket belongs to one season and is drawn from its own
stored data, so an archived season's bracket is drawn exactly as it finished. The
one exception is a drawing that is not complete (see [Edge cases](#edge-cases)).

**Validation and error display.** Three separate failure screens can replace the
bracket: "Invalid bracket ID", "Failed to load bracket: _reason_" with a retry,
and "Data Structure Error — Bracket found but matches data is corrupted". A crash
inside the drawing itself is caught and shown as "Bracket Rendering Error" with
the message and the bracket id, and a retry that redraws.

**Unsaved changes.** None for a player.

**Optimistic updates and rollback.** None for a player.

**Realtime.** The bracket subscribes to its own matches. Every change redraws it.
The app also reads the bracket again each time the connection starts, and when a
bracket is opened a minute or more after its last read. So a score entered while
the bracket was closed appears soon after it is opened. No toast appears for
this. **One limit:** a bracket opened again within a minute, with no realtime
connection, can still show the scores the app held.
See [`the-playoffs-page.md`](the-playoffs-page.md).

**Offline.** The bracket cannot load and shows its failure screen with a retry.

**Toasts and notifications.** "Bracket updated" on every realtime change, and
"That's a wrap" once, the first time the bracket completes while the page
is open.

**URL state.** The bracket id, and the season, which the page adds beside it once it has read the bracket. For a bracket that cannot be read, or an old bracket with no season, the page adds no season: the address keeps what the link carried, such as `?bracket=<id>`. A team
can be in it too (`?team=<id>`, see [One team's path](#one-teams-path)). There is no address
for a round or a match.

**On a phone.** The bracket scrolls sideways: it is never scaled to fit, and a
sixteen-team double-elimination bracket is several screens wide. It is drawn at
full size, with names at 15px and slightly narrower match cards than on a
desktop. It used to be shrunk to 80%, which made the names about 8px. The admin toolbar collapses into a single **⋯** menu in the card
header, holding the same six controls. See
[`cross-cutting/on-a-phone.md`](../cross-cutting/on-a-phone.md).

**Accessibility.** The bracket is a labelled region: "Playoff Bracket: _name_".
Inside it, the drawing is the library's own markup — the match cards are not
buttons, are not in the tab order, and carry no roles, so a keyboard or screen
reader user cannot reach an individual match. Flow hints are added as plain text
with a matching tooltip, so they are readable. The Final Standings card is an
ordinary list and reads well.

**Side effects the user can notice.** None from reading. The library is loaded
on demand the first time any bracket is opened, which is why the first bracket of
a session takes noticeably longer than the second.

## Edge cases

- **A walkover is not drawn as a win.** When a slot faces a stored bye, the
  engine records the win in advance. Until 2026-12-24 the card showed a "W" for
  that match; now both score cells are empty and neither row is marked. The
  stored result is unchanged.
- **When a drawing is not complete.** The bracket is completed, and a match
  outside the grand final has two teams and no result on either side. The
  results themselves are saved in another place, so the standings are not
  affected. An unplayed grand final reset, a bye and an empty slot are normal
  and do not count. On 2026-12-26 this was true for one bracket only,
  "Competitive Fall 2025". A bracket with no season on record shows the sentence
  without the link.
- **Older brackets stored no mark for a bye.** There, an empty slot in a finished
  match, facing the team that went through, reads "Bye". An empty slot in a match
  that is not finished is left as it is, because a team can still arrive.
- **A match with two byes is a real shape**, not corruption. Brackets with many
  first-round byes produce them, and the bye passes through to the next round.
- **A "Grand Final - Round 2" column appears only in a double-elimination bracket
  that needs a reset match** — when the team from the losers bracket wins the
  first grand final. Its slots deliberately carry no flow hints, because both
  teams come from the round before it rather than from the two bracket finals.
- **Team names in a bracket are frozen at build time.** A team renamed
  mid-playoffs shows its old name in the bracket and its new name everywhere
  else.
- **The seed badge and the library's own seed marker are different mechanisms.**
  Round one gets the library's; every later round gets 717rec's. They are meant
  to look the same.
- **Long UUIDs are hidden after the fact.** The library prints the stage name
  as a heading over the bracket, and a stage is named with the bracket id. The
  page finds and hides any id-only text as soon as the drawing finishes, and
  again one second later. Before 2026-11-10 it waited the full second, so the
  raw id flashed on screen as a heading (UX audit PO-04).
- **A completed bracket with no standings row shows no Final Standings card at
  all** rather than an empty one. Only an admin sees anything is missing, via the
  "Recalculate Standings" button that appears for exactly that case.
- **The stored champion and the final must agree.** A bracket whose last match is
  scored but whose champion was never written names no champion and says "The
  result is under review." (since 2026-12-30; before, the page trusted the stored
  champion alone). So does one whose matches deny the stored champion, or whose
  second grand final was needed and has no result. **An old draw without any result
  for its final denies nothing** (Competitive Fall 2025): it names the stored
  champion under the bracket, as before, and has no list of the champion's matches.

## Open questions and verification

- **The bracket is unreachable by keyboard and by screen reader.** The drawn
  matches are plain elements with no roles and no tab stops, so an admin cannot
  score a playoff match without a mouse or a touchscreen. **May be worth treating
  as a bug rather than documenting.**
- **Round headings and flow hints use different names for the same match**
  ("Winners Final" versus "Winner of WB Final"). Harmless but confusing, and both
  strings are defined in the app rather than the library.
- Not confirmed by hand: how a 32-team double-elimination bracket behaves on a
  phone, and whether sideways scrolling inside a card fights the browser's
  back-swipe gesture.
- The four-step progress bar is not drawn on the Playoffs page: the page draws the
  card only after the data is in. This was read from the code and not run in a
  browser.
- Not confirmed by hand: whether the "Data Structure Error" screen has ever
  appeared in practice.
- Assumption: byes going to the top seeds is intended. It follows from rounding
  the team count up and seeding in order; nothing in the app states it as a rule.

Verified against `717rec` commit `ea5c8f4`, except the phone behaviour of the
admin toolbar above, which was changed after that commit — see
[B-24](../bug-triage.md#b-24-bracket-administration-is-unreachable-on-a-phone) —
and the "Loading bracket..." spinner that now shows first, which changed after it
too.
