# Browse teams

## Summary

`/teams` is the league's directory. It lists every team playing this season, with
its record and its power score, and every entry is a way into that team's page.

It is the only page in the app with **display preferences that survive**: how the
teams are laid out, whether they are grouped by division, and how they are
sorted are remembered in the browser between visits. They are remembered per
browser, not per account, and they are never in the address, so the choice
cannot be shared or linked to.

On a phone it also has **Find a team** (2026-12-30): a reader who knows only the name of
a team does not have to know its division. Its text is in the address (`?q=`).

It also **remembers where the user was scrolled to** and puts them back when they
come back with the browser's Back button. In a 2026-11-06 test in headless Chromium
against fake data it did so in every run tried; the interrupt table has the
numbers.

## The simple case

The user opens `/teams`. A heading reads **TEAMS**, with no line beside it.
Two pairs of buttons go with it: **Grid / List**, and **All Teams / By Division**.
On a wide screen they sit to the right of the heading, on a phone under it.

Below that, a grid of small cards, one per team, sorted by power score. Each
card has the team's logo, its name, a division badge, its record, and its power
score. A team with no logo, or with a logo that does not load, shows its
initials (since 2026-12-23; before, the picture was blank). Clicking any of them
opens that team's page.

**Off-season (2026-12-20).** When no listed team has a match won or lost and
no Power Score this season, every card used to read 0-0 and the "Rank" sort
quietly fell back to name order. Now a line under the controls reads "No
results this season yet · each card shows the team's last season · A-Z" (a phone
leaves out "· A-Z", because its Sort control right above says it), the
cards are listed A-Z, and each card's record slot shows that team's **last season**: the season's name over its record ("Fall 2026" over "12–4"), with
that season's stored score beside or under it ("Power 71.3"). The season's name
is there so a past score is not read as a current one. When no score is stored,
the Power part is left out; there is no "—" box (since 2026-12-23; before, the
slot stayed "—"). On a phone a grid card shows the season and the record only. A
last season of only ties reads "Ties only"; a team with no past season reads
"New team" over "No games yet". The last season is picked as on the team page
(see [`team-details.md`](team-details.md)). All last seasons come from one read
of the stored season results, made only when a listed team has no result this
season. While it loads the slot shows a placeholder; if it fails the slot reads
"Record" over "Unavailable" (never 0-0) and one "Last-season records could not
load" card with **Try again** sits above the list. The saved sort is not
changed: once the season has its first result, the saved choice applies again.
A team with a result this season always shows its current record, so in a new
season only that team's card changes. A list card then shows the last season's record and Power; its Games and SOS
blocks, which could only read "—", are left out.

A last season whose results were corrected after it closed shows the record that the
results give, and "Under review" for its Power (2026-12-30). When the results do not give the
right record, that reads "Under review" too. The rule is on the
[team page](team-details.md#the-simple-case). All results of those seasons come from one
read for the whole list, after the cards are on the screen; if it fails, the stored figures stay.

**Find a team (2026-12-30).** Below 768 pixels one search field stands above the list. (A
wider screen has Search in the top bar.) While there is text, the page shows one flat list of
the teams that match, best match first, in the chosen style, also when the view is By
Division: a team is found in every division, not only in the open one. The search is the
same one as in the top bar: it forgives case, quotes, dots and spaces, and "and" for "&". A line says
"3 teams found". With no match it says "No team matches “xyz”." with a **Clear search**
button. If the last read of the teams failed, "We couldn't load the teams. Please try again."
stands there too, because the team can be new (2026-12-31). The × in the field clears it too. With no text the page is the normal one, with the
same division open.

The user opens a team, reads it, and presses Back. `/teams` returns with the
same layout, the same grouping, the same open division and the same search text, and at the same scroll position: in the
2026-11-06 test it landed within 1 pixel of where the user had left.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : arrive at /teams
    loading --> listed : teams arrive
    loading --> failed : the read fails and nothing is cached
    listed --> listed : change layout, grouping, or sort (saved in the browser)
    listed --> division_open : By Division — open one division
    division_open --> listed : close it
    division_open --> division_open : open another (the first one closes)
    listed --> searching : type in Find a team (phone)
    searching --> listed : clear the text
    searching --> [*] : open a team
    failed --> loading : press Try Again
    listed --> [*] : open a team
```

### Arrive

Three preferences are read from the browser before anything is drawn:

| Preference | Choices                | First-ever default                                         |
| ---------- | ---------------------- | ---------------------------------------------------------- |
| Style      | Grid, List             | Grid                                                       |
| View       | All Teams, By Division | **By Division** on a phone, **All Teams** on a wide screen |
| Sort       | Power Score, A-Z       | Power Score (stored as `rank`)                             |

After the first visit the stored choice always wins, including the grouping —
so a user who chose "All Teams" on a wide screen keeps it if they later narrow
the window, and a phone that has been used once keeps whatever was chosen then.

Then the teams are fetched. **Hidden teams are removed**; see
[`foundations/league-objects.md`](../foundations/league-objects.md). Everything
else is listed, in every division, with no paging and no limit.

While the fetch is in flight the page shows three placeholder cards in the
chosen style. Nothing is focused. An address with `?q=` fills in Find a team and shows the
field at every width; it then stays, also when the text is gone.

Arriving does write something, quietly: the three preferences are saved back to
the browser on the first render, whether or not the user touches anything.

### Leave without changing anything

The preferences are already saved. The scroll position is saved continuously
while the page is open, under the name of this route. A scroll event that arrives
as a link is clicked, after the address has changed, is not saved, so the saved
spot is the one the user left from.

Nothing else is recorded, and no draft of anything is kept.

### Begin editing

There is nothing to edit here. "Editing" on this page means a search (see the simple
case), or changing one of the three preferences, and each takes effect immediately: the list fades out and
back in, re-sorted or re-grouped, and the choice is written to the browser at
once. There is no Apply and no Cancel.

**Sort is only reachable on a narrow screen.** On a phone the three preferences
are compact dropdowns reading `Sort: Power Score · View: By Division · Style: Grid`
(the Sort option was called "Rank" before 2026-12-20; it sorts by the raw Power
Score, not the standings order). Off-season the menu reads `Sort: A-Z` and its
Power Score item reads "Power Score (in season)" and cannot be chosen. On
a wide screen only Style and View are drawn, so a desktop user cannot change the
sort at all and is left with whatever a phone last chose, or Power Score. See
[Open questions](#open-questions-and-verification).

### While editing

**All Teams** draws one flat grid or list of every team.

**List style (2026-12-21)** is a compact row: the team's square logo on the
left (96 pixels wide on a phone, 128 from 640, 160 from 768), and beside it the
name, then the stats as label and value pairs, in two columns, or in four when the card
has room for them (544 pixels beside the logo). From a 1280-pixel window the rows
sit two side by side (since 2026-12-23). A record that would wrap takes a full line. About four
complete rows fit on a 390 × 844 phone screen (it was one). The "…" menu button
is named "More for _team_". Grid style is unchanged: it stays art-first.

Every card of a team with a division shows it on a badge here, except the grid cards on a
phone: they have no badge.

**By Division** draws one collapsible section per division, each headed with the
division's name and the number of teams in it, and **only one can be open at a
time** — opening a second closes the first. Opening a section scrolls it to just
below the top of the window, smoothly, which moves the page under the user; the
division that starts open does not, so arriving on the page never moves it.

One division starts open, as soon as the teams have loaded. Which one is not
chosen: it is whichever non-empty division happens to come first, which follows
from the alphabetical order the teams arrive in. A visitor who closes it is not
overruled — the page does not re-open it. Back from a team opens the division the visitor
had open (2026-12-30; before, the first one opened again), and a new sort or view keeps it
too. A reload starts with the first one.

A card does not repeat its section's heading (2026-12-30): when the heading names
the same division, the badge is not drawn, and a screen reader still hears the
division on the card. A badge that says something else than the heading stays.

Sorting applies inside each division as well as across the whole list. Power
Score sorts by power score, highest first, treating a team with no power score as
zero. A-Z sorts by name, ignoring case.

The address holds the text of Find a team as `?q=`, and nothing else: a preference never
changes it. Each letter takes the place of the one before, so typing adds no step to Back.
Enter puts the phone's keyboard away. It opens no team, so nobody lands on a page by
surprise.

### Submit

Nothing is submitted. This page only reads.

Two write actions exist on the cards and both are **admin only**: **Edit** and
**Delete**, in the "…" menu on each card. They belong to
[`admin/manage-teams-and-divisions.md`](../admin/manage-teams-and-divisions.md).
Only an admin sees the menu, with **View Details** as its last item. A visitor or
a player has no menu (2026-12-30; before, theirs held View Details alone, the same
link as the team's name and picture).

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                                                      | Changed while editing                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role      | Decides only whether each card has a "…" menu. An admin gets Edit, Delete and View Details; everyone else has no menu. The list itself is identical for all three roles.                                                                                                                            | Admin granted or revoked elsewhere reaches this page as soon as the profile reloads, and the menus appear or disappear under the cursor. |
| The record's state   | A hidden team is not listed at all. A team with no players, no matches, or no power score is listed like any other.                                                                                                                                                                                 | A team hidden elsewhere stays on screen until this page refetches.                                                                       |
| The season's state   | The list is not filtered by season; it is every team the league has, minus hidden ones. Records and power scores on the cards are the active season's; a team with none shows last season (see the simple case).                                                                                    | A season changeover changes every record on the page at the next refetch, with no sign that it has happened.                             |
| Viewport             | Decides the first-ever grouping default, the card layout, and whether Sort can be changed at all. On a phone a **grid** card shows only the logo, the name, and the record; the division badge, the power score, and the "…" menu are all dropped. A **list** card keeps everything, menu included. | Re-flows on rotation. The stored preferences do not change, so a window resized past the breakpoint keeps the grouping it had.           |
| Keys the app honours | No shortcuts. Tab reaches the preference buttons, Find a team on a phone, then each card's name, and for an admin its menu.                                                                                                                                                                         | Enter opens the focused link. Escape closes an open preference dropdown or card menu.                                                    |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | While editing or submitting                                                                                                                                          |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on this page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Closes an open dropdown or card menu. It does not undo a preference that has already been chosen — there is no undo.                                                 |
| In-app navigation away, or switching tab within the page    | Preferences are already saved. The scroll position is saved too, and was right at the moment of leaving in every 2026-11-06 run (on this page the code before the fix saved it right as well: 5 of 5 after a team link and 3 of 3 after the bottom tab bar; the overwrite with a smaller number was measured on `/history`). An open division and the search text are kept for Back; a new visit starts without them.                                                                                                                                                                                                                                                                                                   | Same. No request is ever in flight from this page except the initial read.                                                                                           |
| Browser back or forward                                     | **Back into `/teams` restores the scroll position.** Measured 2026-11-06 (fake data, headless Chromium, 390 pixels wide): within 1 pixel in 5 of 5 runs at an offset of 304 pixels and in 5 of 5 runs across offsets of 100, 200 and 250 (two, two and one runs); after the Schedule tab of the bottom tab bar, then Back, 3 of 3. The page jumps to the saved spot, holds it for up to three seconds, and stops at once when the reader scrolls (a wheel turn, a touch, a key press or a mouse press). Three other routes (`/stats`, `/history`, `/insights`) run the same code. Forward is the same kind of move; it was not measured in a browser and is covered by unit tests only. Safari and iOS were not tested. | Same.                                                                                                                                                                |
| Reload, or the tab closed                                   | Preferences survive; they are stored in the browser. Scroll position survives a reload (300px before, 300px after in the 2026-11-05 test). A closed tab was not tested. The open division does not.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Same.                                                                                                                                                                |
| Network lost mid-request                                    | Nothing loads. In **By Division** the page shows "We couldn't load the teams. Please try again." with a Try Again button. In **All Teams** the same message appears only when nothing was cached; if a stale list is held, it is shown instead with no warning that it is old.                                                                                                                                                                                                                                                                                                                                                                                                                                          | Preferences still save; they never touch the network.                                                                                                                |
| The request fails or times out                              | The read is retried once, then one of the two states above.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | As above.                                                                                                                                                            |
| The session expires                                         | No effect. The list is public.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | No effect.                                                                                                                                                           |
| The same record changed in another tab, or by another user  | No realtime. A renamed team, a re-tiered team, or a newly hidden team does not reach an open page until a refetch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Same. Two tabs can hold two different lists, and the preferences written by the last one to change win.                                                              |
| Browser autofill or a password manager writes into the form | No effect. Find a team asks for no autofill.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | No effect.                                                                                                                                                           |
| The window loses focus                                      | Nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | **Returning refetches the list if it is over five minutes old.** Records and power scores can change; sorted by Power Score, the cards can reorder under the cursor. |

After an interrupt the user gets the page back with the layout and scroll they
left, and a list that may have moved on.

## Interactions with other systems

**Permissions and roles.** Reading needs nothing. Editing and deleting are
admin-only and hidden rather than disabled. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** The teams are not season-scoped; the numbers on them are.
See [`foundations/seasons.md`](../foundations/seasons.md).

**Validation and error display.** No input, so no validation. Failures become an
in-page card with a Try Again button rather than a toast.

**Unsaved changes.** None exist. Every preference is saved the moment it is
chosen.

**Optimistic updates and rollback.** None on this page.

**Realtime.** None.

**Offline.** A list already fetched stays on screen and every team link still
navigates, because the team pages fetch their own data and will fail there
instead.

**Toasts and notifications.** None from browsing. Deleting a team raises one;
that belongs to the admin document.

**URL state.** Only the text of Find a team, as `?q=`. The style, the grouping, the sort, and the
open division are all invisible to the address, so they cannot be shared,
bookmarked, or reached by a link.

**On a phone.** Grid cards drop to two per row and carry only a logo, a name
(up to two lines), and a record, with no "…" menu — so an admin on a phone must switch to List
before they can edit or delete. Grouping defaults to By Division on a first
visit. Each division header bar is 44 pixels tall on a phone (it was 40), and the
team name on a card is a link with a 32-pixel box (it was 20); the scan read about 26 pixels of it answering a tap, because the text below takes the rest.

**Accessibility.** Tab reaches each team once, at its name, and an admin also
reaches the card's menu. The picture is a second link for a mouse or a finger, out
of the Tab order. Each division header is a single
button carrying the division's name and team count, its expanded state, and the
identity of the list it opens, so it can be reached by Tab and a screen reader
is told when a section opens or closes. Find a team is a search field with that name, 44
pixels tall with 16-pixel text, so an iPhone does not zoom in on it. A screen reader hears
how many teams were found. The smooth scroll on opening a division
is not offered as a preference.

**Side effects the user can notice.** Three preference values are written to the
browser on arrival even if nothing is touched. Nothing is sent to the league.

## Edge cases

- Resolved: **the empty state described filters that do not exist**, and its
  "View All Teams" button did a full browser load of the same address. Both fixed
  — see [B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips). With no
  teams the page now reads "No teams found — There are no teams to show yet. An
  admin adds teams from the admin dashboard.", and there is no button.
- **In By Division mode an empty league reads differently**: "No teams available
  in any division."
- **A division that exists but has no teams is not drawn at all**, so the set of
  headings changes as teams move between divisions.
- **Opening a division scrolls the page.** On a short list this can scroll past
  the heading and the preference buttons. The division that is open on arrival
  is exempt, so a first load leaves the page at the top.
- **Ranking by power score mixes divisions in All Teams mode.** There is no
  division ordering; a Recreational team can appear above a Competitive one.
- **A team with no power score reads "—" on a wide grid card** but sorts as
  zero. A list card shows "—" too, for the power score and for the SOS of a team
  with no matches.
- **Team links are built from the team's name**, not its id, so renaming a team
  changes its address and breaks any link or bookmark to the old one. Two teams
  whose names reduce to the same address would collide; see
  [`team-details.md`](team-details.md).
- **A hidden team is still delivered to the browser** and then removed before
  drawing. Hiding a team keeps it out of the list; it does not keep it secret.

## Open questions and verification

- **Sort can only be changed on a narrow screen.** A desktop user has no sort
  control at all, and is stuck with Power Score unless the same browser was once used at
  phone width. **May be worth treating as a bug rather than documenting.**
- **The stored grouping ignores the screen it is used on after the first visit.**
  The phone-friendly default only applies when nothing has been stored, so the
  intended mobile default is lost as soon as a user changes anything anywhere.
  Worth a product decision rather than a fix.
- Settled: four routes run the scroll restoration (`/teams`, `/stats`, `/history`,
  `/insights`), as [`foundations/navigation.md`](../foundations/navigation.md#arrive)
  now says.
- **Measured on this branch, not yet live: the scroll restoration lands on
  `/teams`.** On 2026-11-05 (production build, fake data, scrolled 300px down a
  1,080px page) Back after a team, Help or Schedule came back at the top. A probe on
  `/stats`, which runs the same code, showed the saved position overwritten with 0
  as the page was left. The code now ignores scroll events after the address changes. The 2026-11-06 runs on the old code did not show that overwrite on `/stats` (the saved offset was right 1 of 1 after a team link and 3 of 3 after the Schedule tab), so the probe was not reproduced and its cause is not known. On 2026-11-06 a test on
  `/teams` landed within 1 pixel in every run; the numbers are in the
  interrupt table above and in
  [navigation](../foundations/navigation.md#open-questions-and-verification). The
  2026-11-06 scripts on the code before the fix gave 5 of 5 at 304 pixels after a team
  link, which does not match the 2026-11-05 result, and 0 of 3 after the Schedule tab
  of the phone's bottom tab bar (the page landed at 86 pixels although the saved
  offset was right), which agrees with it in kind. What differed between the two days
  is not known. While the page is
  still too short to reach the saved spot the code retries with increasing gaps for
  roughly fifteen seconds before giving up. Not tried: a very long list, and Forward
  in a browser.
- Not confirmed by hand: whether the division that opens first looks arbitrary
  to a user.
- Measured 2026-12-19 (headless Chromium, live public data with two names
  swapped in, 320 and 1440 pixels): a long name on a grid card ("Burning Holes &
  Taking Souls", or a 40-character word with no space) wraps to two lines
  instead of being cut to one, and the record (and on a wide screen the division
  and stats) sits at the foot of the card, level with the next card. A name too
  long for two lines ends in "…"; the full name is in its tooltip. Not tried on a
  real phone.
- The page's own test replaces the whole list with a stub, so everything above
  about layout, grouping, and sorting is read from the components rather than
  from a passing test.
- Assumption: the preferences are meant to be per browser rather than per
  account. Nothing stores them against a profile.

Verified against `717rec` commit `ea5c8f4`.
The scroll behaviour changed after that commit: a link now opens the new page at the top ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured in a real browser against fake data on 2026-11-05; see [navigation](../foundations/navigation.md#open-questions-and-verification).
The restore of the scroll position on Back changed again on this branch (not yet live) and was measured on 2026-11-06; the summary, the simple case, the interrupt table and the open questions describe it.
The 44-pixel division header bars and the 32-pixel box of the team name link under "On a phone" came in the public tap-size fix (commit `6e15b27`); measured in a real browser against fake data at 320, 390, 768 and 1280 pixels, not on a real phone.
