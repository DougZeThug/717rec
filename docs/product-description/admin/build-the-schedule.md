# Building the schedule

## Summary

Two dashboard sections put matches on the calendar. **Match Creation** is a form:
an admin picks a date and pairs teams by hand. **Auto Schedule** is a tool: it
reads which teams have timeslots on a date, proposes pairings, lets the admin
edit them, and writes the lot.

They overlap. Match Creation contains a cut-down copy of the auto-scheduler, and
the two copies do not produce the same result. That difference matters and is
described below.

Neither tool edits a match that already exists. Both only create. Changing or
deleting a scheduled match is done elsewhere.

Which teams are available on a date comes from timeslot assignments; see
[`manage-timeslots.md`](manage-timeslots.md).

## The simple case

An admin opens **Auto Schedule**. The settings panel on the left already shows
today's date and three switches: Avoid Rematches on, Dual Match Mode on,
Prioritize Match Quality hidden because dual mode is on.

They pick next Thursday and press **Load Teams**. The middle of the screen fills
with time blocks and the teams assigned to each, and the panel reports "Teams:
24".

They press **Generate Schedule**. A toast reports the quality rating and the
count — "Generated 12 matches. 0 teams unmatched." — and the
Matches tab opens showing the proposed pairings. When a team is left unmatched the
toast names it, for example "1 team unmatched: Alpha." (the singular is correct
since 2026-11-13; before, it read "1 teams unmatched" and named nobody).

They press **Save Matches**. A toast says "Saved 12 matches to the database", the
working state is cleared, and the schedule pages re-fetch.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> empty : open Auto Schedule
    empty --> teamsLoaded : Load Teams for a date
    teamsLoaded --> teamsLoaded : move a team between blocks by hand
    teamsLoaded --> generated : Generate Schedule
    generated --> applied : Apply, or switch to Edit Mode
    applied --> applied : change a team, a time, swap, or remove a match
    applied --> teamsLoaded : Reset (edits discarded)
    applied --> saved : Save Matches (commit — matches created)
    saved --> empty : working state cleared
    generated --> empty : Load Teams again for another date
```

### Arrive

**Auto Schedule** restores whatever it was doing last. Its date, its switches,
its loaded teams, its generated pairings, its edits and its edit mode are all
written to the browser tab as they change and read back on arrival. It is the
only screen in the app that keeps a working draft.

**Match Creation** starts fresh every time: the **next Thursday at noon** and one
empty match pairing. Nothing it holds is remembered.

Neither screen focuses a field on arrival.

### Leave without changing anything

Match Creation records nothing.

Auto Schedule writes its state to the browser tab, debounced by about a third of
a second, whenever anything changes — including simply flipping a switch. That
state is per browser tab and survives a reload and a trip to another dashboard
section. It is cleared only by a successful save.

### Begin editing

**Match Creation.** The first edit is choosing a team, a timeslot, or a date.
Nothing marks the form dirty. Each pairing row offers Team 1, a VS marker, Team 2
and a timeslot, plus a trash button. The team chosen on one side is removed from
the other side's list, so a team cannot play itself.

**Auto Schedule.** There are three separate editing surfaces:

- **Teams tab.** Teams can be dragged between blocks in an interactive mode, or
  added to a block from a Manual Assignment sub-tab. A **Reset** button restores
  the teams exactly as they were loaded.
- **Matches tab.** An **Edit Mode** toggle turns the proposed pairings into
  editable cards: two team pickers, a timeslot picker, a swap button and a
  remove button per match. Turning edit mode on before applying the schedule
  applies it automatically first.
- **Export tab.** No editing, only saving.

The moment edit mode holds anything different from what was generated, the screen
counts it as **unsaved edits** and shows a Reset and a Save Matches button.

Removing _every_ match is a special case: Save Matches refuses it and says "No
Matches to Save". Saving only ever creates matches — it never deletes any — so an
empty edit cannot clear a night that is already in the database. The screen stays
in edit mode with Reset still offered, because what is on screen genuinely still
differs from what is saved.

A schedule that has been generated and never saved is treated as unsaved work
too, edited or not. Either way, leaving the site raises the browser's warning and
choosing another admin section asks "This schedule is not saved yet. Leave and
lose it?" first.

### While editing

**Match Creation** validates nothing until submit. Then it checks every row: both
teams and a timeslot are filled in; the two teams are different; no team appears
in two pairings. A missing date is checked first and stops everything, with a red
toast titled "Pick a date".

Otherwise **every** bad row is marked at once. Each one gets a red edge and a
message naming itself — "Match 2 still needs team 2 and a timeslot", "Match 3
uses a team already playing in match 1. A team can only play once a night." The
toast is titled "Missing details" and repeats the message when one row is wrong,
or says how many rows need fixing when several are. Rows are numbered on screen,
so the number in the message points at something the admin can see.

**Auto Schedule** validates continuously in edit mode and blocks Save when the
result is invalid. It refuses a match with a team missing, a team playing itself,
an empty timeslot, or the same team in two matches at the same time. Rematches
are a **warning**, not an error: the card gets an amber edge reading "Rematch —
these teams have already played", and Save still works.

Four refusals are worth knowing:

- Generating with teams loaded for a **different calendar day** raises "Teams Out
  of Date" and does nothing.
- Applying pairings generated for a **different day** raises "Schedule is out of date" and
  does nothing.
- Saving matches applied for a **different day**, after the date picker moved,
  raises "Schedule is out of date" too, names the day they were made for, and writes
  nothing. Both Save buttons refuse: Save Matches in edit mode, and "Save
  Schedule to Database" on the Export tab.
- Applying a schedule that pairs teams from different time blocks raises
  "Schedule Validation Failed" and does nothing.

### Submit

**Match Creation.** "Create Matches" reads "Creating..." while it runs. It finds
the active season, builds one match per pairing at the chosen date and time, and
numbers courts **within each timeslot** — two matches at 6:30 are Court 1 and
Court 2, and 7:00 starts again at Court 1, the same rule Auto Schedule uses. On
success the form resets to one empty pairing and the next Thursday, and the
schedule re-fetches. One toast fires, titled "Matches created" and naming the
count and the date.

**Auto Schedule.** "Save Matches" (or "Save Schedule to Database" on the Export
tab) validates, warns about rematches, then inserts every match at once with
courts numbered per timeslot. On success a toast says "Saved _N_ matches to the
database" and **the working state is cleared**, so the screen goes back to empty.

On failure both raise a red toast carrying the server's reason. Nothing is
partially rolled back: the write is one insert, so it either all lands or none of
it does. **The screen is put back as it was found**, so a failed save leaves any
hand edits, the applied draft and the quality figures exactly where they were and
the save can simply be tried again.

**Neither tool checks whether these matches already exist.** Auto Schedule does
refuse to save the same schedule twice:

- **While a save runs, a second press does nothing.** Both Save buttons share
  this rule. They are disabled during the whole save, the checks included.
- **After a save, the same schedule is refused** with a red "Already saved"
  toast, also after more edits. Only a new Generate makes a schedule that can be
  saved. A Generate that fails does not change this.
- **"Export to Match Form" does not open Save again.** Pressing it again after a
  save puts the generated schedule back on screen, without the hand edits. That
  night is already saved, so Save is refused and there is no leave warning. Edit
  Mode is the same when no matches are left to edit.
- **Work done while a save runs is kept.** The save writes what was on screen
  when Save was pressed. An edit or a new schedule made after that stays on
  screen as unsaved work. A new schedule can then be saved. An edit to the saved
  schedule cannot: change that match on the Schedule page.

These can still create every match twice:

- saving the same night from another tab, or by another admin;
- saving again after a reload, or after leaving Auto Schedule and coming back,
  when the schedule is still on screen.

## The two auto-schedulers agree on the time

Match Creation's inline auto-schedule and the standalone Auto Schedule section
share the pairing algorithm, and both turn a time block into a real clock time
before the pairing becomes a match.

- The **inline** one alternates within the block — the block's main time for the
  first match, its second time for the next — and drops the pairing into the form
  as an ordinary editable row.
- The **standalone** one resolves the block to its two times and spreads the
  block's two rounds across them, so a `MidEarly` block fills 7:00 PM and then
  7:30 PM. Each team plays once at each.

With Dual Match Mode on, the standalone tool never sees a block name at all: its
scheduler already keys each pairing by the clock time it assigned.

### Block sizes with Dual Match Mode off

Both tools run the same standard pairing step, so both follow the same rules for
a block. **Built 2026-11-13 (PR-S).** Doug uses Dual Match Mode, so standard mode
got no new engine for odd blocks: it stops early and says why.

| Teams in a block                   | What Generate does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0                                  | Nothing. The block is skipped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 1                                  | The team has nobody to play. It is counted as unmatched, named in the toast, and shown with an "Unmatched" badge on the Teams tab.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2                                  | One match between the two. Neither team is unmatched. (Before, Generate failed for the whole night.)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 4, 6, 8 and so on (even)           | Every team plays twice, once in each of the block's two times. If the first try cannot do that, or gives a list that cannot be split into the block's two times, Generate tries once more with perfect matchings and uses that result only when it breaks no rule (no Competitive team against a Recreational team, no rematch except between two Recreational teams). A block whose first try throws and that has no rule-following schedule still stops: the admin sees one red toast, "Failed to generate match pairings. Please try again.", and the console holds the cause ("N teams don't have 2 matches"). |
| 3, 5, 7 and so on (odd, 3 or more) | **Generate stops before it makes anything.** A red toast names every odd block by its time and team count, then says to move a team or use Dual Match Mode. Nothing is generated and nothing can reach Save.                                                                                                                                                                                                                                                                                                                                                                                                       |

The message reads like this: "Block Early Pair (6:30-7:00 PM) has 5 teams. Standard
mode needs an even number of teams in a block. Move a team, or use Dual Match Mode
on the Auto Schedule screen." Two odd blocks give one message that names both.
Only that one red toast shows. (Before 2026-11-23, Auto Schedule added a second,
generic "Generation Failed" toast beside it. It is gone.)

**Four teams in two blocks (Standard mode, Dual Match Mode off).** Four teams in two
blocks need 8 matches, but only 6 different pairs exist, so 2 repeats are
unavoidable. Generate still builds the schedule. The repeated pairs show amber
(they are flagged as rematches). This line is about Standard mode only.

Dual Match Mode is on by default and is not changed: it gives an odd block a third
match at the next half-hour, so nobody sits out (`dualBlockScheduler.ts:87-88`,
`scheduleOdd.ts:84`). Match Creation has no Dual Match Mode switch, so there an odd
block means moving a team, or building that night on the Auto Schedule screen.

**The amber alert under the team preview** (titled "Odd number of teams detected",
or "Some teams will be unmatched" when a team is counted as unmatched) reads
differently by screen. Changed 2026-11-13 (QA follow-up to PR-S):

- **Auto Schedule, Teams tab, Dual Match Mode on:** "Some time blocks have an odd
  number of teams. Dual Match Mode is on, so an odd block gets a third match slot
  and Generate does not stop. A team alone in its block has nobody to play." It
  lists two suggestions: add teams, or move teams. It no longer tells the admin to
  turn Dual Match Mode on, because it is already on. (Before, it did.)
- **Auto Schedule with Dual Match Mode off, and Match Creation:** "Some time blocks
  have an odd number of teams. In Standard mode, Generate stops when a block of 3
  or more teams has an odd number. Move a team, or use Dual Match Mode on the Auto
  Schedule screen. A team alone in its block has nobody to play." It lists the same
  two suggestions and a third: "Use Dual Match Mode on the Auto Schedule screen".
  Match Creation has no Dual switch, so it always shows this text.

**The Match Creation preview toast.** **Preview Available Teams** raises a
"Warning" toast when a block has an odd number of teams: "Blocks with an odd number
of teams: Early, Late. Generate stops on a block of 3 or more teams until it is even.
A team alone in its block is left unmatched." It names each odd block. Before
2026-11-13 it ended "Some teams may not get matched.", which was wrong for a block of
3 or more: Generate stops there.

A time the app cannot read is now refused before the insert, with a red toast
naming the match. It can no longer reach the database.

### What the Prioritize Match Quality switch does

**Built 2026-11-17.** Before, this switch did nothing at all. Now it works in
**Standard mode only**. Both tools show it. Auto Schedule hides it while Dual Match
Mode is on, because Dual Match Mode does not read it. Doug's usual Dual night does
not change.

**For each pair the division score counts first, and the skill part is small.** The
skill part takes at most 0.5 off a pair. It comes off every pair, so it also sways the
choice between cross-division pairings. With the switch on, each round first pairs as
many teams as it can, then division, then skill. In blocks of 20 or more teams the
skill parts of one round could add up past one division step. The tool does not guard
against that, and the real block sizes are UNKNOWN. The switch does not promise that
divisions stay apart: some mixed blocks force one cross-division pair with the switch
on or off.

| Switch            | What Generate does                                                                                                                                                                                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Off (the default) | Scores each pair by division only: 10 for the same division, 5 for neighbouring divisions, 0 for Competitive against Recreational (paired only when nothing else works). This is the same as before. Nothing extra is read.                                                                                                 |
| On                | Reads the real power score, strength of schedule, win record and game record of each team, once. It prefers teams that are close on those four. A wide gap takes a little off the pair's score, at most 0.5. Every round also pairs as many teams as it can, so a smaller round never wins, even if its pairs score higher. |

Four fixed weights set how much each one counts: power score 5, strength of
schedule 3, win record 3.5, game record 2. No screen lets the admin change them.
They are not the power score weights and not the division weights.

What the admin may notice with the switch on:

- **Scores can read a little lower.** A pair from the same division scores between
  9.5 and 10. A pair from neighbouring divisions scores between 4.5 and 5. When the
  two teams are not close, that pair scores a little under 5, so the preview flags
  it with the tooltip "These teams may not be evenly matched". Teams that are very
  close still score exactly 10 or 5. "Very close" means a weighted gap under about
  3.1%: for example, power scores within about 8 points and the other three numbers
  level. A night that averaged exactly 8.0 with the
  switch off can average 7.97 with it on. The Export tab still shows 8.0, but the rating can
  drop from Excellent to Good.
- **The red "N Warnings" badge does not count these pairs.** With the switch on or
  off, it counts only rematches and forbidden pairs (a score of 0). A
  neighbouring-division pair with a gap keeps its amber card and tooltip, and the card
  prints its score cut to two decimals, for example 4.99, so a pair under 5 does not read 5.0.
- **A team with no data counts as level.** A team with no power score, or with no
  decided matches, is left out of that comparison. It is not treated as weak.
- **A failed read stops Generate.** If the ratings cannot be loaded, a red toast
  says: "Failed to generate match pairings: Could not load the team ratings that
  Prioritize Match Quality needs. Turn off Prioritize Match Quality and try again."
  Turn the switch off and press Generate again. Nothing is generated.
- **Nothing is saved.** The switch changes only which pairings Generate proposes. No
  power score, standing or past match changes.
- **What a seeded test shows.** A good schedule is one where no pair bends a rule and
  the Apply step can place every match into the block's two time slots. In 9 of the 12
  tested cases the switch on found a good schedule in all 40 blocks (360 of 480
  blocks). The switch off found 268, 293 and 321 of the same 480, depending on how the
  matching library behaves in the browser (a separate check reproduced the totals for the switch off; no test pins them). In 2 cases
  no good schedule exists when no pair may repeat on a night (3 Competitive, 1 Intermediate and 2 Recreational teams at 6
  teams, and 5, 1 and 2 at 8 teams). In 1 case one exists but neither setting finds it
  (2 Competitive, 2 Intermediate and 2 Recreational teams at 6 teams). The tests use
  random ratings and 6 to 12 teams. Real block sizes are UNKNOWN. In no tested block
  did the switch on give a bad list where the switch off gave a good one.
- **Where no good schedule exists, a rule still bends, and the switch on is not always
  better.** A block of 6 with 3 Competitive, 1 Intermediate and 2 Recreational teams
  has no good schedule under either setting (when no pair may repeat on a night), and the same holds for 5, 1 and 2 teams
  in a block of 8. In a block of 6 with 2 Competitive, 2 Intermediate and 2
  Recreational teams a good schedule exists, but neither setting finds it. With the
  switch on, Generate stops less often than with it off in the blocks of 8. Two things
  go the other way. In blocks of 6 teams with 3 Competitive, 1 Intermediate and 2
  Recreational teams, the switch on can bend more rules than the switch off
  (34 against 21 bent pairs in the plain library), because the switch off has 19 of 40
  lists that Apply cannot place into the two time slots (the switch on has 6). And in
  1 of 40 blocks of 8 teams with 5 Competitive, 1 Intermediate and 2 Recreational
  teams, the switch on stopped where the switch off finished: the admin sees a red
  error toast. See the decision log, "Quality switch result".

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Changed while editing                                                                                                     |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| The user's role (visitor, player, admin)           | Only an admin reaches the dashboard; see [`../foundations/accounts-and-roles.md`](../foundations/accounts-and-roles.md#how-pages-are-gated).                                                                                                                                                                                                                                                                                                                                             | Losing admin elsewhere leaves both tools on screen and the save fails.                                                    |
| The record's state                                 | Neither tool reads existing matches except to warn about rematches. Matches already on the schedule are invisible here.                                                                                                                                                                                                                                                                                                                                                                  | No effect. A match created elsewhere while the tool is open is not noticed.                                               |
| The season's state (active, archived, playoffs on) | Every match is attached to the **active** season. With no active season, Match Creation fails on submit and Auto Schedule saves matches attached to no season at all.                                                                                                                                                                                                                                                                                                                    | Activating a different season mid-edit changes which season the next save writes to, silently.                            |
| Viewport                                           | Match Creation stacks its pairing rows. Auto Schedule keeps its settings panel above the tabs on a narrow screen; the editable match cards stack their two team pickers. The Match Creation date button is never wider than its card, and the small "(yyyy-mm-dd)" copy of the date inside it shows only from 440 pixels wide. The two Auto Schedule tab labels ("Auto-Loaded Teams", "Manual Assignment") wrap onto two lines below 345 pixels wide instead of running into each other. | No effect beyond re-flowing.                                                                                              |
| Keys the form honours                              | Tab moves through the date button, then each pairing's controls in order, then the action buttons.                                                                                                                                                                                                                                                                                                                                                                                       | Enter opens the date picker when it is focused. Escape closes an open dropdown or the date popover and does nothing else. |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                         | While editing or submitting                                                                                                                                                                                                 |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. Neither tool has a Cancel button.                                                                                                  | Closes an open dropdown or date popover. Auto Schedule's **Reset** discards edits back to the generated schedule with no confirmation. Nothing aborts a request already sent.                                               |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                              | **Match Creation loses everything with no warning**, including switching dashboard section. **Auto Schedule loses nothing** — its state is written to the browser tab. Switching between its own three tabs is always safe. |
| Browser back or forward                                     | Steps to the previously opened section, or out of the dashboard from the first one.                                                           | **Asks first** now, the same question a section switch asks; see [`the-admin-dashboard.md`](the-admin-dashboard.md).                                                                                                        |
| Reload, or the tab closed                                   | Match Creation returns to the next Thursday and one blank row. Auto Schedule returns exactly as it was.                                       | Auto Schedule shows the browser's own "leave site?" prompt when there is unsaved work, then restores everything if the admin stays or reloads anyway. Match Creation loses the lot with no prompt.                          |
| Network lost mid-request                                    | Nothing to lose.                                                                                                                              | The save fails, a red toast carries the reason, and nothing is queued. Auto Schedule's working state is **not** cleared, so the admin can press Save again once the connection is back.                                     |
| The request fails or times out                              | Cannot happen.                                                                                                                                | Both keep everything on screen. A save that timed out may still have created the matches; pressing Save again would then create them a second time.                                                                         |
| The session expires                                         | No effect while reading.                                                                                                                      | The save fails. Nothing signs the admin out or moves them.                                                                                                                                                                  |
| The same record changed in another tab, or by another user  | No realtime. Neither tool notices matches created elsewhere.                                                                                  | **Two admins can generate and save schedules for the same night**, producing two full sets of matches. Nothing detects it.                                                                                                  |
| Browser autofill or a password manager writes into the form | Nothing on either screen is a text field a password manager would fill.                                                                       | Same.                                                                                                                                                                                                                       |
| The window loses focus                                      | Returning re-fetches teams once past their five-minute window. Auto Schedule's loaded blocks are **not** re-fetched — they are its own state. | A team hidden or renamed elsewhere can change the team pickers under the cursor.                                                                                                                                            |

## Interactions with other systems

**Permissions and roles.** Admin only, by the route gate, with the database
enforcing the same rule on the insert.

**Season scoping.** Every created match is attached to the active season at the
moment of saving. Neither tool lets an admin choose a season.

**Validation and error display.** Match Creation checks on submit and reports one
generic toast. Auto Schedule checks continuously, disables Save, and marks the
offending card in red with the reason on it. Rematch warnings never block.

**Unsaved changes.** Auto Schedule asks before its work is lost — on leaving the
site, on switching admin section, on any link in the site chrome, and on browser
Back — and counts a generated-but-unsaved schedule as work, not only hand edits.
See [`the-admin-dashboard.md`](the-admin-dashboard.md). Match Creation has no
guard, so nothing asks about a half-filled match form.

**When the team list will not load.** Match Creation shows "We couldn't load the
teams. Please try again." with a Try again button, in place of the form. Auto
Schedule's manual assignment panel says the same in place of itself. Both used
to draw their controls with empty team pickers and say nothing, which reads
exactly like a league with no teams in it. Both keep the form when a _later_
refresh fails and the teams are already loaded: the pickers still work, so
taking them away would help nobody.

**Optimistic updates and rollback.** None. Both wait for the server.

**Realtime.** None.

**Offline.** Loaded teams and generated pairings stay on screen. Saving fails.
Auto Schedule's draft survives, so the work is not lost; Match Creation's is.

**Toasts and notifications.** Frequent. Loading teams, generating, applying,
auto-assigning times, and saving each raise exactly one. Up to three are shown at
once ([B-13](../bug-triage.md#b-13-only-one-toast-is-shown-at-a-time-so-paired-messages-are-lost)),
so a rematch warning raised immediately before a success message survives.

**URL state.** The two tools have addresses — `/admin/batch-matches` and
`/admin/auto-schedule` — but nothing inside them does. Neither the date, the
settings, nor the proposed schedule is in the address bar, so a proposed
schedule still cannot be shared for review.

**On a phone.** Both tools work but are cramped. The editable match cards stack
into a tall column, and the Teams tab's block view needs a lot of scrolling. The
three Match Rules switches — Avoid Rematches, Prioritize Match Quality and Dual
Match Mode — each have a 44-pixel tap area around a switch that looks the same.
Each sits in its own row 44 pixels tall, so the tap areas no longer overlap
(since 2026-11-11; before, the switches sat close together and a tap in the gap
between two of them went to the lower one).

**Accessibility.** Every picker has a label tied to its match. The generated
schedule's quality badges carry text as well as colour. The team-selection grids
respond to Enter and Space as well as a click.

**Side effects the user can notice.** Saved matches appear on the schedule, on
team pages, and in every "next match" card the moment those pages re-fetch. No
notification is sent to any team.

## Edge cases

- **The Match Creation date picker allows Thursdays only.** Its caption used to
  promise "or another date for special events" and disagree with the control.
  Fixed — see [B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips). The
  caption now says Thursdays only, and matches what the picker does.
- **Auto Assign Timeslots cycles a fixed list by position**, so the fourth
  pairing always gets 6:30 PM whether or not those teams are free then. It also
  waits half a second before its toast for no reason the user can see.
- **Court numbers do not know the venue.** Both Match Creation and Auto Schedule
  number courts per timeslot, so the two agree, but neither knows how many courts
  the venue actually has.
- **A block with an odd number of teams (3 or more) stops Generate when Dual Match
  Mode is off.** Changed 2026-11-13 (PR-S). Before, the night reached Save and
  failed there with "Team is scheduled for multiple matches at 6:30 PM" (3, 7 and 9
  teams), or failed at Generate with only "Failed to generate match pairings"
  (5 teams of one division). Now the toast names each odd block and says to move a
  team or use Dual Match Mode; nothing is generated. **A block with one team is not
  an error:** that team is counted as unmatched and named in the toast. A block of 2
  plays one match. With Dual Match Mode on, an odd block gets a third match at the
  next half-hour.
- **A normal block of 6 teams used to make Generate fail; it now retries.** Found
  2026-11-13: about 1 block in 10 of 6, 8 or 10 teams made Generate fail in the
  Node tests, and about 1 in 5 in a real browser (the matching library also crashes
  there; see the decision log, "Browser finding"), with or without rematch history.
  The admin saw only the red toasts "Failed to generate
  match pairings. Please try again." and (on Auto Schedule, until 2026-11-23) "Generation Failed"; the cause ("1 teams
  don't have 2 matches") was in the console. Fixed 2026-11-14 (PR #1741,
  part 3): when the first try throws, or gives a list that cannot be split into the
  block's two times, Generate runs once more with perfect matchings and uses that
  result only if no pair breaks a rule. **A block whose first try throws and that has
  no rule-following schedule still stops with the same error and the same red toast**
  (11 of 1,501 six-team blocks in the QA grid). If the first try gives a list, that list is kept even when
  it bends a rule. No rule was relaxed. Dual Match Mode is not affected. See the decision log, "Pairing
  retry result".
- **If the rematch history cannot be loaded, Generate warns and goes on.**
  Changed 2026-11-23. Before generating, the app reads which teams already played
  this season (`fetchSeasonHistoryForTeams`). That read now **throws** when the
  database fails. Generate catches it, shows one default (not red) toast, "Warning
  — Rematch history could not be loaded; pairings may repeat opponents", and still
  generates with the season treated as having no history. The pairings are the same
  ones the old silent fallback gave. The toast shows in Match Creation's inline
  auto-schedule and in Auto Schedule, both Dual Match Mode on and off. **No active
  season does not warn:** that is a real empty state, so Generate runs with no
  history and no toast. A different read failure (a timeout, a lost connection)
  does warn. See [B-75](../bug-triage.md#b-75-a-failed-rematch-history-read-was-shown-as-no-history).
- **"Open Full Auto Schedule" changes tab in place.** It does not reload the
  page. Auto Schedule's own Export step no longer offers a way out to Match
  Creation: the two tools keep separate state, so that button always landed on
  an empty form.
- **Auto Schedule's draft is per browser tab.** A second tab starts empty and can
  save a conflicting schedule.
- **No tool looks for matches that already exist.** Auto Schedule refuses a
  second save of the same schedule in the same visit, also after "Export to
  Match Form" is pressed again. Another tab or a reload can still create every
  match twice. See [Submit](#submit).
- **A generated match removed in edit mode is gone from the proposal**, and Reset
  is the only way back.
- **Removing every match and saving no longer writes the original schedule back.**
  It used to fall back to the pre-edit set and report "Saved N matches"; it now
  refuses with "Nothing to save".

## Open questions and verification

- **Auto Schedule saving matches at midnight is fixed, and never happened.**
  With Dual Match Mode **off**, every match in a block carried the block's _name_
  as its time — the same value for all of them. Because each team plays twice in
  a block, the duplicate-team check refused the save every time, so no time was
  ever written and no live match was ever stored at midnight. With Dual Match
  Mode on, the default, times were always correct. Both paths now save. See B-03.
- **Every timeslot picker now lists the real block times.** Auto Schedule's
  edit-mode picker, Match Creation's per-row picker, and Auto Assign Timeslots
  all read the same block constants, so they cover 5:00 PM to 9:30 PM and cannot
  drift apart. Auto Schedule previously offered 6:00 PM to 10:00 PM and Match
  Creation kept two copies of its own list, both of which offered 10:00 PM — a
  time no block starts and nothing else in the app will ever hand out.
- Resolved: **"Go to Batch Matches" and "Open Full Auto Schedule" did nothing.**
  Both set a URL fragment nothing listened for. They were treated as a bug
  ([B-21](../bug-triage.md#b-21-eight-controls-do-nothing-when-pressed)). The
  fragments were the admin tab ids, so tab navigation was the intent, and both
  buttons were made to change tab in place. **"Go to Batch Matches" has since
  been removed** — Match Creation keeps its own state, so the button opened a
  blank form beside copy claiming the matches already existed. The Export step
  now says the matches are ready and waits for Save, and Save is also offered on
  the Matches step so the admin never has to leave it to write the schedule.
  Saving from the Matches step converts the pairings on screen, so it works
  before "Export to Match Form" has been pressed and, after a regenerate, saves
  the new pairings rather than the older applied draft.
- **Resolved in part: a second press on a slow save no longer doubles the
  night.** Auto Schedule now ignores it ([Submit](#submit)). It also refuses a
  save after "Export to Match Form" is pressed again. Still open: a save from
  another tab, or after a reload. The database does not stop these. To undo a
  doubled night, an admin deletes the matches one at a time. Worth raising as a
  product question.
- **"Special events" still cannot be scheduled from Match Creation at all.** The
  caption no longer promises them ([B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips)),
  but a non-Thursday match must still be created another way. Worth raising as a
  product question.
- Not confirmed by hand: whether the browser's leave-page warning actually
  appears, and what it says in each browser.
- Not confirmed by hand: what makes a rating Excellent rather than Good. That belongs
  with power score; see [`../stats/power-score.md`](../stats/power-score.md). How the
  Prioritize Match Quality switch changes the pairing is described above. It was
  read from the code and tested with seeded fake data, not tried on a real league
  night.
- Not confirmed by hand: what Auto Schedule saves when there is no active season.
  The code attaches the matches to no season rather than refusing.
- Assumption: "Dual Match Mode" means every team plays two matches in
  consecutive blocks, as its help text says. The pairing behaviour was read from
  the code, not observed.

Verified against `717rec` commit `ea5c8f4`, except the Prioritize Match Quality
switch, which works since 2026-11-17 (see "What the Prioritize Match Quality switch
does" above and the decision log, "Quality switch result"), and the timeslot behaviour above,
which was changed after that commit — see B-03 in
[`bug-triage.md`](../bug-triage.md#b-03-with-dual-match-mode-off-the-auto-schedulers-save-is-always-refused) —
and the two navigation buttons, changed after it too; see
[B-21](../bug-triage.md#b-21-eight-controls-do-nothing-when-pressed). The 44-pixel
tap areas on the Match Rules switches changed after that commit as well (the
admin phone polish), and again in the Wave 8 phone polish (2026-11-11): the
44-pixel rows were measured in headless Chromium with fake data at 320 and 390
pixels, not on a real phone.
The narrow-width layout fixes (commits `b603506` to `6efea84`) changed the Viewport row above after that commit. They were measured in a real browser against fake data, not on a real phone or tablet.
