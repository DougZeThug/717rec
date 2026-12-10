# Managing teams and divisions

## Summary

Two dashboard sections cover the league's competitors. **Teams** creates and
edits teams, sets each team's division, replaces logos in bulk, and approves
people joining a roster. **Divisions** manages the tiers themselves — their
names, their display grouping, and the weights that feed power score.

The two are joined by one idea worth stating early: **hiding a team is done by
moving it into a division called Hidden.** There is no hide switch. The division
dropdown on a team row is the hide control, and nothing on the screen says so.

What a team, a division, and a division weight are is settled in
[`../foundations/league-objects.md`](../foundations/league-objects.md) and
[`../glossary.md`](../glossary.md). Membership approvals are described in
[`handle-requests.md`](handle-requests.md); playoff seeds are set in the bracket
editor and are described in [`run-the-playoffs.md`](run-the-playoffs.md).

## The simple case

An admin opens the **Teams** section. Three cards count the teams: Total Teams,
Assigned to Divisions, Unassigned. Below them are four tabs — Manage Teams,
Create Team, Update Logos, Member Approvals — with Manage Teams open.

Manage Teams is a search box, a division filter, and a table of every team
including hidden ones. Each row is a logo, a name, a division dropdown, and an
Edit button.

The admin picks a different division from a row's dropdown. A prompt asks first,
because the change is written the moment it is confirmed and there is no undo.
Confirming keeps the prompt on screen reading "Changing..." until the write
lands, then a toast says "Division updated" and the table re-fetches. **There is
no Save button** — the prompt is the save.

In the **Divisions** section, each division is a row of name, display division,
weight, and Edit and delete buttons. Pressing Edit turns the row into three
inputs; Save writes them and a toast says "Division updated".

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> list : open Teams or Divisions
    list --> confirmDivision : change a team's division dropdown
    confirmDivision --> list : Cancel (nothing written, the trigger still reads the old division)
    confirmDivision --> list : Change division (commit — no undo; the prompt stays up while it writes)
    list --> dialog : Edit a team, or Create Team
    dialog --> list : Cancel (nothing written)
    dialog --> list : Update or Create Team (commit)
    list --> inlineEdit : Edit a division row
    inlineEdit --> list : Cancel (fields restored)
    inlineEdit --> list : Save (commit — weight changes rescore live seasons)
    list --> confirmDelete : delete a division
    confirmDelete --> list : Cancel, or refused because the division is in use
    confirmDelete --> list : Delete (commit — irreversible)
```

### Arrive

The Teams section fetches every team **including hidden ones** and the list of
divisions, and shows a spinner until both arrive. If the team list fails to
arrive it says "We couldn't load the teams. Please try again." with a Try again
button, in place of the section. Update Logos does the same. Both used to draw
an empty list under zeroed counts, which reads as a league with no teams.

**A later failure does not take the screen away.** The error stands in only when
nothing ever loaded. If a background refresh fails after a good load, the teams
already on screen stay on screen — they are still the truth, just not the newest
one, and blanking a working table would be worse than the failure. Everywhere else in the app,
hidden teams are filtered out; this is the only screen that shows them.

The Divisions section fetches divisions ordered by weight, heaviest first, and
shows "Loading divisions…" until they arrive. With none, it shows "No divisions
yet. Create one to get started."

Nothing is focused on arrival and nothing is prefilled.

### Leave without changing anything

Nothing is recorded. The search text and the division filter are **not**
remembered: leaving the Teams section and coming back gives an empty search and
"All Divisions". The open tab within the section is not remembered either — it
returns to Manage Teams.

### Begin editing

There are four different editing surfaces and they behave differently.

**A team's division dropdown** has no editing state at all. Choosing a value
writes it immediately.

**Edit on a team row** opens a dialog headed "Edit Team: _name_" holding the
name, the division, the image, and a list of player names. It is dirty from the
first keystroke and shows nothing to say so. Below 768 pixels it is a bottom
sheet (since 2026-11-11; it was a centred pop-up). A swipe down does not close
the sheet, so a stray swipe while scrolling the long form cannot throw the edits
away. Only its Cancel or Update Team button closes it. From 768 pixels up it is
the centred pop-up, as before.

**Create Team** is the same form, empty, shown inline as a card rather than a
dialog. Its Cancel button returns to **Manage Teams**, which also discards
whatever was typed.

**Edit on a division row** replaces the row's three cells with inputs, filled
from the row. Cancel restores all three and closes the editor.

### While editing

The team form has one rule, checked on submit: the name must not be blank
("Team name is required"). Division may be None. Players may be empty; blank
player rows are dropped when the form is submitted rather than flagged.

Uploading a team image is its own action inside the form. It runs at once,
raising "Working on the image", then "Image uploaded" or "Couldn't upload the image", and
disables the submit button while it runs. The upload happens **before** the form
is saved, so an image uploaded and then cancelled has still been uploaded.

The division editor says why it refuses. Pressing Save with a blank name raises
**"Add a name"**; with a weight that is not a number greater than zero it
raises **"Check the weight"**. The row stays open in both cases, so the mistake can
be corrected in place.

A division whose display grouping is "Hidden" has both Edit and delete disabled,
with a tooltip explaining why.

**Caution: past titles find their weight by division name.** If you rename a
division, or type a new division name for a team with **Edit Divisions** on a
past season (History page), any title or runner-up finish saved under the old
name no longer matches a division. The career bonus then leaves it out: it earns
0 points. A playoff season saved under the old name is left out of the average of
the team's other playoff seasons. Only when none of the team's playoff seasons has
a weight is the team's current division used, and the playoff bonus is 0 only if
that has no weight either. Run the unrated-division check
(`supabase/scripts/check_unrated_divisions.sql`, steps in
[`OPERATIONS.md`](../../OPERATIONS.md) section 6f) before a rename and after Edit
Divisions on a past season.

**The check cannot see every rename.** If the division has a name of two or more
words (for example Competitive Low), renaming it does **not** make its old titles
unrated. They silently take the weight of the first word instead: 1.00 for
"Competitive" in place of 0.95. Nothing is flagged. Tell the developer before you
rename a multi-word division. A one-word division (for example Cuspers) does become
unrated when renamed, and the check flags it.

### Submit

**Division dropdown.** Picking a division opens a prompt — "Change this team's
division?" — naming the team and where it is going, and warning when the target
is Hidden. Cancel writes nothing and needs no revert, because the trigger is
controlled from server data and still reads the old division.

Confirming writes. The prompt **stays up** with a spinner reading "Changing...",
and both its buttons are dead until the write lands. That is deliberate: its
overlay is what keeps Edit on the same row out of reach, and an Edit saved
mid-write could commit last and undo the division change. Success raises
"Division updated"; failure raises "Update Failed — Failed to update team
division. Please try again." Either way the prompt closes. There is no undo: the
previous division is not recorded anywhere the admin can reach.

**Team form.** The button reads "Update Team" or "Create Team" and is disabled
while an image is uploading. On success the dialog closes and the list
re-fetches. A creation raises **one** success toast. It used to raise two — one
from the save, one from the screen — see
[B-27](../bug-triage.md#b-27-several-actions-raise-two-success-toasts).

**Division row.** Save writes name, display grouping and weight together, then
raises "Division updated" and clears the cached weights so power score
recalculates against the new value. Failure raises "Failed to update division"
with the server's own reason. If the database refuses the write and says nothing
(the division was deleted in another tab, or admin access was removed), the
reason reads "Nothing was saved. This division may have been deleted, or your
admin access may have changed. Refresh the page and try again."

**Division create.** The New Division dialog closes only when the division was
created. If the database refuses the insert and says nothing (admin access was
removed), the dialog stays open and the toast "Failed to create division" reads
"Nothing was created. Your admin access may have changed. Refresh the page and
try again."

**Division delete.** The trash button opens a confirmation reading "Delete
division _name_? This cannot be undone. Divisions currently assigned to any team
or bracket cannot be deleted." Pressing Delete checks both of those and refuses
with a counted message — "Division is in use by 3 teams and cannot be deleted" —
rather than deleting. It also refuses a division that has power-score snapshots
or team-division history ("Division has team-division history and cannot be
deleted"), so a division any team ever sat in cannot be deleted. It also
refuses a division that archived season data still names ("Division is used by
archived season data and cannot be deleted") and a division whose weight was
ever edited ("Division has weight history and cannot be deleted"). A new
division with its first weight untouched can still be deleted. When nothing
references it, the division is deleted permanently.

## Hiding a team

To hide a team, set its division to the one named **Hidden**. From then on the
team is filtered out of the teams list, the compare page, and everywhere else
that reads the public team list. Its past matches still count for the teams that
played it. Its memberships are not revoked.

To unhide it, set its division back to a real one.

The consequences are worth stating plainly:

- **Hiding also changes the team's division**, so its power score is now weighted
  as a Hidden-division team, and its old tier is not recorded anywhere.
- **The Hidden division is matched by its name**, not by a flag. Renaming it
  un-hides every team in it at once.
- The Divisions screen protects a division whose _display grouping_ is "Hidden",
  which is a different field from its name. See
  [Open questions](#open-questions-and-verification).
- **No admin screen deletes a team.** Deletion exists in the product and is
  reachable from the public teams page, not from here. That delete removes the
  team row first and the team's logo files after; if the database refuses the
  delete, the logo files stay, and a failed file cleanup only leaves unused files behind.

## Update Logos and Member Approvals

**Update Logos** lists every team including hidden ones as a card with its logo,
a status of Optimized, Legacy or Missing, a percentage bar, a search box, a
status filter and a sort. Choosing a file for a card uploads and saves it
immediately, with no confirmation and no preview step, and raises "Logo updated".
There is no way to remove a logo from this tab. The preview box on each card (80 pixels) shows the whole logo; before, the logo was drawn at 144 pixels and only its middle 80 showed, with 32 pixels cut off on every side.

**Member Approvals** carries a red count badge on its tab when people are
waiting. It is described in [`handle-requests.md`](handle-requests.md).

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Changed while editing                                                                                                                                                                                                                     |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role (visitor, player, admin)           | Only an admin reaches the dashboard; see [`../foundations/accounts-and-roles.md`](../foundations/accounts-and-roles.md#how-pages-are-gated). Every admin sees every control.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Losing admin elsewhere leaves every control on screen and the writes start failing.                                                                                                                                                       |
| The record's state                                 | A hidden team appears in this list and nowhere else. A division in use has its delete refused, not hidden. A division displayed as Hidden has Edit and delete disabled.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | A team hidden in another browser keeps its old division here until a re-fetch.                                                                                                                                                            |
| The season's state (active, archived, playoffs on) | Teams and divisions are **not** season-scoped, so the screen looks the same in every season state.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Changing a division weight moves power scores in live seasons only. Archived seasons are frozen; see [`../foundations/seasons.md`](../foundations/seasons.md#what-frozen-means).                                                          |
| Viewport                                           | The three count cards stack. Below 640 pixels the four tabs sit in an even grid, two rows of two, and a long label wraps inside its tab (since 2026-11-11; before, they wrapped unevenly onto two or three rows). From 640 up they sit in one row that wraps. Edit Team is a bottom sheet below 768 pixels. On Divisions the New Division button keeps its full width and the line beside it wraps (since 2026-11-11; at 320 and 390 pixels its words ran past the button). The team table becomes one card per team with a full-width division dropdown. The divisions table becomes cards. The Create Team form fits its card on a 320 pixel phone: its Cancel and Create Team buttons wrap onto two rows below 328 pixels wide. On an Update Logos card the "Add Logo" label wraps onto two lines below 355 pixels wide instead of being cut off. | No effect beyond re-flowing.                                                                                                                                                                                                              |
| Keys the form honours                              | Tab reaches the search box, the filter, then each row's dropdown and Edit button.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Enter in the team name field submits the form. Escape closes the confirmation or an open dropdown, and on a wide screen the team dialog (the phone Edit Team sheet ignores it). Escape does **not** leave a division row's inline editor. |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                           | While editing or submitting                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect.                                                                                                      | On a wide screen Escape closes the team dialog and discards it with no confirmation. On a phone the Edit Team sheet ignores Escape, a tap outside and a swipe (read from the drawer library's code); its Cancel discards with no confirmation. The division editor's Cancel restores all three fields. The Create Team tab's Cancel returns to Manage Teams. Nothing aborts a request already sent. |
| In-app navigation away, or switching tab within the page    | Nothing is lost. The search and filter reset when the section is reopened.                                      | **Everything typed is lost, with no warning** — including switching between the four tabs inside the Teams section. A division change already sent still lands.                                                                                                                                                                                                                                     |
| Browser back or forward                                     | Steps to the previously opened section, or out of the dashboard from the first one.                             | Same as navigating away. A section holding unsaved work asks first; this one holds none.                                                                                                                                                                                                                                                                                                            |
| Reload, or the tab closed                                   | Returns to the same section, with an empty search and the Manage Teams tab.                                     | Everything in a form is lost. A sent write still lands. An uploaded image stays uploaded whether or not the form was saved.                                                                                                                                                                                                                                                                         |
| Network lost mid-request                                    | Nothing to lose.                                                                                                | The write fails and a red toast says so. The division dropdown snaps back to the value it was showing. Nothing is queued and nothing retries.                                                                                                                                                                                                                                                       |
| The request fails or times out                              | Cannot happen.                                                                                                  | The team dialog stays open with its contents. The division dropdown keeps its old value. The messages are generic for teams and the server's own for divisions.                                                                                                                                                                                                                                     |
| The session expires                                         | No effect while reading.                                                                                        | Writes fail. Nothing signs the admin out.                                                                                                                                                                                                                                                                                                                                                           |
| The same record changed in another tab, or by another user  | No realtime here. The list is up to five minutes stale.                                                         | **Two admins editing the same team overwrite each other silently.** The last write wins and neither is told.                                                                                                                                                                                                                                                                                        |
| Browser autofill or a password manager writes into the form | The team name asks the browser for an organisation name and may be autofilled. The search box may be too.       | Same. Validation still runs only on submit.                                                                                                                                                                                                                                                                                                                                                         |
| The window loses focus                                      | Returning re-fetches teams and divisions once past their five-minute window, so rows can re-order or disappear. | A row can move under the cursor while its dropdown is open.                                                                                                                                                                                                                                                                                                                                         |

## Interactions with other systems

**Permissions and roles.** Admin only, by the route gate. The database enforces
the same rule separately, so a stale browser's writes are refused rather than
applied.

**Season scoping.** Teams and divisions are not season-scoped. The same team
carries across seasons, which is what makes career numbers possible. Only the
team's _record_ is per season.

**Validation and error display.** One rule on the team form, shown under the
field. The division editor validates by refusing to act, with nothing shown. The
division delete's two in-use checks produce counted, specific messages.

**Unsaved changes.** Not handled anywhere on either screen.

**Optimistic updates and rollback.** None. The division dropdown disables and
waits rather than showing the new value early.

**Realtime.** None. Another admin's changes do not arrive.

**Offline.** Lists already read stay on screen. Every write and every image
upload fails.

**Toasts and notifications.** One toast per action, except team creation which
raises two and shows only the second. Team failures use a generic per-feature
sentence; division failures carry the server's reason.

**URL state.** The two sections have addresses — `/admin/teams` and
`/admin/divisions`. Nothing inside them does: the tab, search text, filter, and
the team being edited are all invisible to the address bar.

**On a phone.** The four tabs — Manage Teams, Create Team, Update Logos, Member
Approvals — sit in an even grid of two rows of two instead of running off the
screen, so Member Approvals can be touched. Edit Team opens as a bottom sheet
that only its own buttons close. The New Division button keeps its words inside
it. The team table becomes cards, each with a
full-width division dropdown, so the single most consequential control on the
screen is also the easiest to hit by accident. Both the division filter and each
row's division dropdown are 44 pixels high.

**Accessibility.** Every division dropdown is labelled "Set division for _team
name_". Edit buttons are labelled with the team name. The team form's fields have
real labels and their errors are tied to them.

**Side effects the user can notice.** Changing a team's division rewrites its
division name on the current season's stored stats, and leaves past seasons
alone. Changing a **division weight** clears the cached weights and re-rates every
live season's power scores; archived seasons do not move.

## Edge cases

- **Changing a division has no undo.** It is asked about first, but once
  confirmed the previous division is not recorded anywhere the admin can reach.
- **Hiding a team is the same dropdown**, so the prompt naming Hidden is the
  only thing standing between a mis-click and a team leaving the public site.
- **A team can be created with no division and no players.** It appears in the
  Unassigned count and in every public list.
- **An image uploaded in a form that is then cancelled is still stored.**
- **A blank player row is dropped silently** rather than reported.
- **A division's weight accepts any positive number**, including values far
  outside the 0.7–1.0 range the help text suggests.
- **Deleting a division that no team uses succeeds instantly** and cannot be
  undone, unless a history check above refuses it.

## Open questions and verification

- **The Divisions screen protects the wrong field.** Edit and delete are disabled
  when a division's _display grouping_ is "Hidden", but teams are hidden by being
  in a division whose _name_ is "Hidden". If those two do not coincide on the
  live data, the Hidden division can be renamed or deleted, which would un-hide
  every hidden team at once. **May be worth treating as a bug rather than
  documenting**, and it is the first thing to check by hand.
- Resolved: **the division editor failed silently.** It was treated as a bug
  ([B-21](../bug-triage.md#b-21-eight-controls-do-nothing-when-pressed)). A
  blank name and a non-positive weight each now raise a message saying what is
  wrong, and the row stays open for correction.
- Resolved: **the Create Team tab's Cancel button was wired to an empty
  function.** It was treated as a bug
  ([B-21](../bug-triage.md#b-21-eight-controls-do-nothing-when-pressed)). It now
  returns to _Manage Teams_, which also discards what was typed.
- Resolved: **team creation raised two toasts**, so the screen reported the same
  success twice. Fixed — see
  [B-27](../bug-triage.md#b-27-several-actions-raise-two-success-toasts).
  One "Team created" toast is raised now.
- **A table `team_season_opt_out` exists in the schema and nothing in the app
  reads or writes it.** The Hidden division appears to have replaced it. Worth
  confirming before anyone relies on it.
- Not confirmed by hand: whether the live database's Hidden division has "Hidden"
  as its display grouping as well as its name.
- Not confirmed by hand: what a team page shows for a team whose division was
  deleted out from under it.
- Not confirmed by hand: whether an approved membership still grants scoring
  rights after its team is hidden.
- Assumption: playoff seeds are never set from these screens. Only the bracket
  editor writes them.
- Not confirmed on a real phone: the team image file picker (Upload Image)
  inside the Edit Team bottom sheet. No bottom sheet held a file picker before.
  Doug's own-phone check is still to do. In headless Chromium with fake data the
  sheet opened at 390 pixels with every field, the division picker worked, and
  Cancel and Update Team were in reach.

Verified against `717rec` commit `ea5c8f4`, except the division-editor and
Cancel behaviour above, which was changed after that commit — see
[B-21](../bug-triage.md#b-21-eight-controls-do-nothing-when-pressed) — and the
wrapping tabs and 44-pixel selects above, changed after it too (the admin phone
polish).
The narrow-width layout fixes (commits `b603506` to `6efea84`) changed the Viewport row above after that commit. The Update Logos preview (commit `0942667`) and the Member Approvals phone layout (commits `afda9d1` to `e3a8bdd`) changed after that too, and the tap-size fixes made the tabs, the division dropdowns and the text fields 44 pixels (commits `96b6036` to `8626e6c`). They were measured in a real browser against fake data, not on a real phone or tablet.
The Edit Team bottom sheet, the 2 by 2 tab grid and the New Division button
came in the Wave 8 phone polish (2026-11-11). They were measured in headless
Chromium with fake data at 320, 390 and 1280 pixels, not on a real phone. A test
pins that a swipe cannot close the sheet.
