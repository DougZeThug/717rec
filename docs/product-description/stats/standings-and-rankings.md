# Standings and rankings

## Summary

`/stats` is the league table. It shows every team in the active season with its
record, its power score, its strength of schedule, its streak, and whether it has
moved since the last snapshot. It is the page a player checks to see where their
team sits.

The page is read-only and public. Nothing on it can be changed by anybody,
including an admin. What a user _can_ change is how it is arranged: by division
or as one list, sorted by any column that has values of its own — eight on a
wide screen, four on a phone — and, on a phone, compact or detailed.

The standings are ordered by **power score**, which is a rating rather than a
count of wins. What power score is and how it moves is owned by
[`power-score.md`](power-score.md); this document owns the table around it.

## The simple case

A player opens `/stats`. The page is built so the rows come first (changed
2026-12-23). At the top is the title "Standings" with the Power Score "i" beside
it, the "Updated" time with its refresh button, and one small line with the
season and the week, "Winter 2026 • Week 4".

- **On a wide screen** the "Insights" button is on the title line. One strip
  follows: "Ranked by **Power Score**, highest first" on the left (it follows the
  sort), then **Find my team** for a member, Division / All and the collapse
  chevron on the right. The tables are right under it.
- **On a phone** two short lines of controls follow: Division / All beside
  Compact / Detailed, then "Ranked by Power Score ↓" with **My team** for a
  member. The cards are right under them. "More stats ↓" beside the season jumps
  past the cards to the rest of the page.

Inside the card the teams are split by division, strongest division first, each
division its own table. Rows are ordered by power score, best first. Each row
shows the team's rank inside its division with its overall rank in brackets, its
logo, its name, any badges it has earned, then Power, W-L, Win %, Games, Game %,
SOS, Streak, and Overall Power change (an arrow).

**Before a division's first game** it gets no table. A division counts as
not started while every team in it is 0-0 with no games and no power score. As
soon as one team in the division has played (a tie counts), the whole table
shows, zeros included. Nothing about the ranking changes; only what is drawn.

- **While no division has a game** the standings card is replaced by one block,
  and which one depends on where the league is (changed 2026-12-23; the Home page
  and the Schedule use the same rule):
  - **Between seasons** (also when the active season's start date is still ahead):
    the heading "Between seasons", "The next season starts Thursday, January 7."
    when the day is known, then "Fall 2026 champions" with one row per champion
    (logo, division, the team name as a link; three columns on a desktop; 48 pixels
    tall below 1024 pixels wide since 2026-12-24, so two full career rows show on the
    first screen of a phone), and the
    link "Fall 2026 final standings →" to that season on `/history`, where its
    recap is already open. On a phone "Insights →" is on the same line (since
    2026-12-24); it goes under the first link when the text is too large. If the
    champions cannot be read, or the season had none, a plain link "Last season's
    champions →" goes to `/history` instead, with no error box, and "Insights →"
    stays beside it.
  - **Playoffs:** "Playoffs are on", one line, and the link "Go to Playoffs". It
    used to say off-season.
  - **In a season with no result yet**, or when the page cannot tell: "No games
    yet", then one row of division names with their team counts (for example
    "· Int High 6").

  While the season loads, the page keeps its loading skeleton, so the block is
  drawn once and in its final form. If that read fails, the "No games yet" block
  shows. While the champions load, the block keeps the height of three champion
  rows, so the career table under it does not jump when they arrive. With fewer
  champions, or when they can't be read, the table moves up: an empty space there
  would be worse.
  Nothing is ranked yet, so the "Ranked by" line, the switches, the "More stats"
  link and the phone's "League Leaderboard" are hidden too.

- **In a partly started season** the divisions that have played show their
  tables, and the divisions that have not collapse into the same block, headed
  "No games yet", below the tables.

On a phone a "More stats" heading follows the rows, with the "Insights" button
and the "League Leaderboard" top three (both were above the rows before
2026-12-23). Below the standings are three more cards, all collapsed: "Performance Charts",
an all-teams career power score chart, and "Career Statistics". While no
division has a game, "Performance Charts" is not shown (it has nothing to draw)
and "Career Statistics" starts open and comes directly after the block, above
"More stats" and the career chart, because career totals are the only live
numbers. On a cold load the page keeps each card's size while it loads (the
closed chart card, eight grey career rows), so nothing below moves. Off-season
the career read starts as soon as the small seasons read finds no active
season, before the team list arrives. It reads only what the table and its CSV
show (no archived matches, no division history); its numbers are the same as
the full career read's. Sweep, clutch and division records come from the full
read on the pages that show them.

**After a corrected result (2026-12-30)** the career table, its cards and its CSV follow the
[team page's rule](../teams/team-details.md): a figure counts the new result or reads "Under
review". The teams whose figure is under review have no number, and they stand last. Only
in the order by titles they do not stand last: they keep the place that their stored count
gives them, still with no number. A team that one
of them can be ahead of or behind shows "–" in place of its number, and nobody moves up into a
place that is not sure. The all-teams chart draws no point for a score under review and names
it under the chart. One line over the table says why. The stored numbers show first; the league's results come after them, from
the read that the Record Book and Insights share. While they load, or when they cannot be
read, the stored numbers stand.

> _Technical note:_ the table read is `useCareerRankings({ tableOnly: true })`, checked by
> `useCheckedCareerTable`;
> `tests/careerTablePath.integration.test.tsx` checks that its numbers equal the
> full read's.

"Career Statistics" picks its layout from the room in its own card, not the
window: the table needs 858 pixels, so below that (a 768 to about 1000 pixel
tablet) it shows the phone's cards instead.

The cards have one control line in both views (changed 2026-12-24; before, sort
buttons showed only in Detailed): "Ranked by Power ↓" on the left and Compact /
Detailed on the right. "Ranked by" is the same picker as the season standings
have. On a phone it offers Power, Win %, SOS and Titles, and adds the column a
shared address names. On a tablet it offers all eight table columns. The arrow
turns the order round. The line fits one row from 360 pixels; at 320 pixels, with
large text, or with a wider column name on a small phone, Compact / Detailed
drops under it. The number on the right of a Compact card is always the one that
orders the rows, with its name: Power, Wins, Win %, Games, Game %, Playoff,
Titles or SOS. Ranked by Titles, the card leaves out the title seal, which says
the same count. The Detailed view shows the playoff record on a tablet, and on a
phone when the rows are ranked by it.

Above the rows a line says who is in the list: **"All-time · 51 teams, past teams
included"** (2026-12-26). The number is the number of rows. The rank on a team's
page counts current teams only, for example "5th of 27 current teams", so the two
can differ with nothing wrong.

An **info button, "What is Career Power Score?"**, sits beside the heading. See
[power score](power-score.md#season-career-and-why-they-disagree). At the table's narrowest the Team column is 150 pixels, so a long name
wraps to two lines there instead of being cut (measured 2026-12-19 in headless
Chromium on live public data: 857 pixels of room shows the cards, 858 the table
with no cut cell). The cards keep the Compact or Detailed choice saved on the device. Logos in the list
are small copies, and those past the first eight rows load when they come
within about a screen.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : open /stats
    loading --> table : teams arrived (and the matches too, when sorted by streak)
    loading --> failed : teams failed
    loading --> empty : nothing failed, but there are no teams
    failed --> loading : press Try again
    table --> table : change division/all, change sort, expand a row
    table --> table : a refetch changes the numbers underneath
    table --> table : a refetch fails (the table stays, the Updated line says so)
```

### Arrive

Three things load together: every team with its season numbers, every match, and
the previous ranking snapshot used for the trend arrows. Until the teams are
back, the page header (the "Standings" title and the season line) shows above a
skeleton in the shape of the content — a table of five grey rows, four summary
cards, two chart panels and a list. The header keeps its
height while the "Updated" time is missing, so nothing under it moves when that arrives. The header is there in
every state, so the page always names itself.

The rows need only the teams: rank, order, tie-breaks, divisions, Power, W-L,
Win %, SOS and badges all come from them. The matches feed only the Streak
column, so the table shows as soon as the teams arrive, and each Streak cell
holds a grey placeholder (not "N/A") until the matches follow. Sorted by streak
(`?sort=streak`) the order itself comes from the matches, so the page waits for
them then. A failed matches read costs only the streaks: the table stays, the
Streak cells keep their placeholder (it stops moving, so it does not look like
loading forever; a screen reader still hears "Streak not loaded"), and the
"Updated" line says the refresh failed. The "Standings couldn’t load." box is
for a failed teams read only. Every other cell, and the order, are the same
either way.

> _Technical note:_ `tests/standingsRowsWithoutMatches.integration.test.tsx`
> checks this.

The ranking itself is worked out in the browser from the teams that arrive. The
power score is not: it is computed on the server and read as a number.

Teams in the **Hidden** division are dropped before the table is built, so a team
that stopped playing disappears from the standings while its results still count
for everyone it played.

**Nothing is written by arriving.** The trend baseline is written by a scheduled
job on the server, never by a page being opened.

The page is built to restore its scroll position when the user comes back to it
with the browser's back button. It came back from a team page in the tests. After a
top-bar link it landed at the top in the one test that tried it, and no person has
checked the page by hand. The test notes are in the last paragraph of this document.
How the restore works is in [navigation](../foundations/navigation.md#arrive).

### Leave without changing anything

Nothing is recorded and nothing is kept, except the compact-or-detailed choice on
a phone, which is remembered in the browser, and division-or-all and the sort,
which are in the address. The season standings sort is `?sort=` and the career
rankings sort is `?csort=`: the column name for highest first (`?sort=wins`) and
`-asc` added for lowest first (`?sort=sos-asc`). The default sort, power score
highest first, writes no parameter, so a plain `/stats` stays plain. A column the
page does not know falls back to the default. Each sort change replaces the
current history entry, so Back does not step through old sorts. The sort only
changes the order the rows are shown in; the rank number in the first column
follows it, as before. An address with `?csort=` opens "Career Statistics". When
it is the first page of a visit, such as a shared link, the page also goes down
to that card after its rows load, unless the reader has already scrolled.

### Begin editing

There is nothing to edit. The table has four controls and none of them writes
anything:

- **Division / All.** Splits the table by division, or shows one list of every
  team. On a wide screen this is in the card header and disappears when the card
  is collapsed; on a phone it sits above the cards.
- **A column heading.** Sorts by that column, and pressing the same heading again
  reverses it. Every heading except **#**, **Division** and
  **Overall Power change** sorts. Each
  one is a button, so Tab reaches it and Enter or Space sorts.
- **A row.** Pressing a row highlights it. On a phone in compact view it also
  opens two extra numbers and a "Compare Team" button.
- **"Ranked by" (phone).** The phone's own picker with Power Score, Win %, SOS and
  Wins, in both Compact and Detailed; a sort that came from a shared address is
  added to the list. The arrow beside it turns the order round.
- **The chevron (wide screen).** Collapses the whole standings card. A phone has
  none.

### While editing

Sorting re-orders every division at once and re-numbers the division ranks to
match, so the number in brackets — the overall rank — and the number before it
can disagree in ways that only make sense for the column being sorted.

Switching to **All** sorts the whole list by power score regardless of the column
chosen, then applies whatever sort is set on top of it. The division column
appears and the bracketed overall rank disappears, because in that view the two
are the same number.

The sort and the Division / All choice are written to the address (see
[Leave without changing anything](#leave-without-changing-anything)).

### Submit

Not applicable. This page has no commit of any kind.

## How the table is ordered

The default order is **power score, highest first**. Ties are broken in this
order, and only for power score:

1. **Higher division first.** Competitive, then Intermediate, then Recreational.
   A stronger division outranks a better record.
2. **Higher win percentage.**
3. **Team name, alphabetically.**

Two rules matter more than they look:

- **The comparison uses the number as displayed**, rounded to one decimal. Two
  teams shown as 62.4 are a tie and go to the tiebreakers, even when the stored
  numbers differ in the third decimal.
- **A missing Power or Streak sorts last**, whichever direction the sort is set
  to. A team that has not played has no rating rather than a rating of zero, so
  its Power column reads "—", and it has no streak, so its Streak column reads
  "N/A". Sorting either column ascending therefore does not put those teams
  first, which surprises people. The rule covers those two columns only. On
  W-L, Win %, Games and Game % the same team sorts as a zero, because zero wins
  and zero games are true of it. **SOS is different again**: a team that has
  faced nobody is given the middling 0.5 default rather than a zero, so it
  sorts mid-table there.
- **Streaks sort by run length, wins above losses.** `W10` is above `W2`, which
  is above `L1`, which is above `L9`.

Division rank is worked out inside each division using the same sort. Overall
rank is the row's position in the full sorted list.

## What each column means

| Column               | What it is                                                                                                                                                                                                                                                                                                                                                                 | Shown             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| #                    | Division rank, with overall rank in brackets. In All view, overall rank alone. **Not sortable** — the number is the row's position under the current sort, so it has no values of its own.                                                                                                                                                                                 | always            |
| Team                 | Name, logo, and up to four badges. Links to the team's page. A compare icon appears on hover.                                                                                                                                                                                                                                                                              | always            |
| Division             | The team's division.                                                                                                                                                                                                                                                                                                                                                       | All view only     |
| Power                | Power score, one decimal, coloured in eight bands from gold down to red. "—" when the team has not played.                                                                                                                                                                                                                                                                 | always            |
| W-L                  | Matches won and lost.                                                                                                                                                                                                                                                                                                                                                      | always            |
| Win %                | Match win percentage, one decimal, coloured in four bands. Wins divided by wins plus losses: a tie is left out.                                                                                                                                                                                                                                                            | always            |
| Games                | Games won and lost across all matches.                                                                                                                                                                                                                                                                                                                                     | wide screens      |
| Game %               | Game win percentage.                                                                                                                                                                                                                                                                                                                                                       | very wide screens |
| SOS                  | Strength of schedule, three decimals. The average division weight of the opponents faced — **not** the average power score of opponents.                                                                                                                                                                                                                                   | always            |
| Streak               | The current run, as `W3` or `L2`. "N/A" for a team with no completed match. A grey placeholder while the matches load.                                                                                                                                                                                                                                                     | always            |
| Overall Power change | How far the team has moved in the overall Power ranking since the last snapshot, in every view and sort: a green up arrow, a red down arrow, or nothing. The arrow beside the rank itself shows only for All teams by Power, highest first. On a phone the arrow stays under the rank, and in every other view a line above the cards says "Arrows: Overall Power change". | always            |

The streak counts **playoff matches too**. The matches this page loads include
completed playoff matches for the season being shown, so a team that lost its
first playoff match shows `L1` even after a winning regular season.

## Modifiers

| Modifier              | Set at arrival                                                                                                                                                                                                                                                             | Changed while editing                                                                                         |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| The user's role       | No effect. A visitor, a player, and an admin see an identical table. Nothing is highlighted for the signed-in user's own team.                                                                                                                                             | No effect.                                                                                                    |
| The record's state    | A team with no completed match shows "—" for Power, "N/A" for Streak, and sorts to the bottom. A hidden team is absent.                                                                                                                                                    | A result approved elsewhere changes a team's numbers on the next refetch, with no announcement.               |
| The season's state    | The table always shows the active season and never says which one, except through the season badge above it. There is no season picker here — past seasons are at [`history/past-seasons.md`](../history/past-seasons.md).                                                 | A season activated elsewhere changes the whole table under the user once the ten-minute season cache expires. |
| Viewport              | On a wide screen the table is a real table, with Games appearing at medium width and Game % at large. On a phone it is a list of cards with a compact/detailed toggle and one "Ranked by" picker instead of column headings; the top-three leaderboard is under the cards. | Rotating a phone into landscape does not switch to the desktop table; the breakpoint is width alone.          |
| Keys the page honours | Nothing is focused on arrival and there are no shortcuts. Tab reaches the Power Score help, Refresh and Insights, then the toggles, each sortable column heading, then each team link and compare link in turn.                                                            | A focused heading sorts on Enter or Space. Each heading also carries its sort state for screen readers.       |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                | While editing or submitting                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on this page.                                                                                                                                                          | No effect. Nothing on this page can be cancelled, because nothing is in progress.                                                                                                                                                                                                                                                                           |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                                                                                     | The expanded row is lost. The division-or-all choice (`?view=all`) and the sort (`?sort=`, `?csort=`) are in the address: they come back with Back and with a reload, not when the reader returns by a link to plain `/stats`. The compact/detailed choice on a phone survives, because it is stored in the browser.                                        |
| Browser back or forward                                     | Returns to the previous page.                                                                                                                                                                        | Coming back from a team page restores the scroll position, the view and the sort (a top-bar link landed at the top in the one test that tried it; see the last paragraph of this document). A user who sorted by SOS, opened a team, and came back sees the same SOS order at the same scroll offset.                                                       |
| Reload, or the tab closed                                   | Reloads everything.                                                                                                                                                                                  | After a reload the expanded row is lost, the view and the sort stay (they are in the address), and the scroll position stays where it was (300px before, 300px after in the 2026-11-05 test). A closed tab was not tested. The page keeps its scroll position in the tab's memory, and a new visit to plain `/stats` starts from the default sort and view. |
| Network lost mid-request                                    | Under the header, one box reads "Standings couldn’t load." with one **Try again**. Offline it adds one line: "You’re offline. Standings load when the signal returns." It never shows the raw error. | Nothing in flight to lose. A background refetch that fails leaves the old numbers on screen, and the "Updated" line reads "Could not refresh. Showing the last loaded data (2:41 PM)." with **Try again**.                                                                                                                                                  |
| The request fails or times out                              | As above. Reads are retried once before the box appears.                                                                                                                                             | As above.                                                                                                                                                                                                                                                                                                                                                   |
| The session expires                                         | No effect. The standings are public.                                                                                                                                                                 | No effect.                                                                                                                                                                                                                                                                                                                                                  |
| The same record changed in another tab, or by another user  | Not applicable before arriving.                                                                                                                                                                      | **There is no realtime here.** A score approved by an admin does not reach the table until something causes a refetch — returning to the tab, or remounting the page. Numbers then change under the user with no announcement and no highlight.                                                                                                             |
| Browser autofill or a password manager writes into the form | No effect. There are no fields on this page.                                                                                                                                                         | No effect.                                                                                                                                                                                                                                                                                                                                                  |
| The window loses focus                                      | No effect.                                                                                                                                                                                           | Returning to the tab refetches the teams and matches. The table can therefore re-order itself while the user is reading it. The trend arrows stay still (they flashed again until 2026-12-13).                                                                                                                                                              |

## Interactions with other systems

**Permissions and roles.** None. Everything here is public and read-only. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** Everything on the page except the two career cards is the
active season. The career cards say so in their headings. See
[`foundations/seasons.md`](../foundations/seasons.md).

**Validation and error display.** Nothing to validate. A first load of the teams
that fails shows the "Standings couldn’t load." box under the page
header (changed 2026-12-21; it used to be a full-screen red panel that also said to
refresh the page). While **Try again** works, the box and its button stay, the
button's icon spins and the button does nothing more. When the standings arrive,
keyboard focus moves to the page title. A refresh that fails after a good
load keeps the table, and the "Updated" line says the refresh failed, with **Try
again** (changed 2026-12-19). Before, any failed refresh, such as one dropped
league-night poll, replaced the table with the error panel. A failure inside the
career or chart cards is contained to that card.

**Unsaved changes.** None.

**Optimistic updates and rollback.** None.

**Realtime.** None. See
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Offline.** On a visit with no data yet, the page shows the "Standings
couldn’t load." box with the line "You’re offline. Standings load when the signal
returns." (it used to say "No teams have been added yet", which was false). The
page decides "offline" from the browser's online flag, never from an error's
wording. Standings already on screen stay. Nothing is cached for offline reading.

**Toasts and notifications.** None. This page produces no messages at all.

**URL state.** The Division / All choice is in the address: `/stats?view=all`.
Divisions is the default and is written as _no_ parameter, so a plain `/stats`
stays plain and `/stats?view=all` is the shareable form. The choice replaces the
current history entry rather than adding one, so Back leaves the page rather than
stepping through view changes.

The sort is in the address too (`?sort=`, see
[Leave without changing anything](#leave-without-changing-anything)). Only the
expanded row and the collapsed cards are lost on navigation.

**On a phone.** The table becomes cards, and the first card is about 296 pixels
down a 390-pixel phone (it was 553 until 2026-12-23, measured with fake data in
headless Chromium). Compact shows rank, team, record and one large number on the
right: Power, or Win % or SOS when that is the sort, so the number on show is the
one that orders the rows. Sorted by Wins it stays Power, because the wins are in
the record. A shared address can carry a sort that only the desktop table offers
(Streak, Games, Game %): then that number is the one on the right. Detailed shows a power gauge and a four-box grid of Games, Win %, SOS
and Game %. The Compact / Detailed choice is remembered between visits. A control
that does not fit (at 320 pixels, or with large text) drops to the next line. The
"League Leaderboard" top three is under the cards, always by power score,
whatever the sort is set to. Below 640 pixels its title is one line above the
three cards. The Power Score help scrolls inside when it is taller than the room
under its button. See
[`cross-cutting/on-a-phone.md`](../cross-cutting/on-a-phone.md).

**Your team (2026-12-19).** For a signed-in member with an approved team that
has a row in the current standings, that row carries a small "YOUR TEAM" tag in
words (inside its team link, so a screen reader hears it with the name) and an
orange left edge, in the desktop table and in the phone's Compact and Detailed
cards. One small **Find my team** button (in the desktop strip; on a phone it
reads "My team" and sits beside "Ranked by") scrolls that row to the middle of the screen
(instantly when the reader asks for reduced motion) and moves keyboard focus to
its team link. It never reorders the list: the official order is the same
signed in and signed out (`RankingsTable.findMyTeam.test.tsx`). Visitors, members
waiting for approval, and members whose team has no row (a division with no
games yet is one ruled line) see neither.

**Accessibility.** Each sortable column heading is a button inside the header
cell, so it is a Tab stop and sorts on Enter or Space; the cell carries a sort
state that a screen reader announces. Each rank cell has a spoken label
that includes the movement — "Division rank 3, overall rank 7, moved up 2
positions". Rows are deliberately not focusable, because they contain links.
Trend arrows do not animate (changed 2026-12-13). Every moved team used to
pulse with a round green or red burst for 1.5 seconds on each load and refetch.

A team link is spoken by its visible name, then the record (changed
2026-11-10). It used to be "View _Team_ team details", which did not start with
the name a voice-control user reads on screen. The logo inside the link is
hidden from screen readers, so the name is read once. The same holds for the
career rankings cards.

On a phone in Compact view, a tap anywhere on a card opens its details (Compare
Team, and those of Power, Win % and SOS that the card does not show: two of them,
or all three when a shared address sorts by Streak, Games or Game %). The figure on the right is also a real button, so
Tab reaches it after the team link and Enter or Space opens the details. It is
spoken as "Power 71.3 Excellent, _Team_ details" and says whether the details are
open. Compare Team is one link drawn as a button (it was a button inside a link,
which made two Tab stops for one action).

Every Power Score band colour reaches 4.5:1 or more on the paper and on a
paper card, in both themes (changed 2026-12-19; see
[`power-score.md`](power-score.md)). The green "moved up" arrow and number use
a darker green in light too.

The Win % and SOS figures reach 4.5:1 in the light theme too (changed
2026-11-11). Each takes the lightest shade of its colour that passes. Win %
(and Game %) uses a darker green, orange and red; its blue already passed. SOS
uses a darker green (easy), orange (moderate) and red (hard), and a still deeper
red for a very hard schedule. On the cream paper (2026-12-19) the SOS green and
orange take one shade darker again, and in dark the two reds are one shade
lighter (very hard stays the deeper of the two), so SOS reads at 4.5:1 or more
on the paper and on a paper card in both themes. Win % takes the same step on
the paper: green and orange one shade darker, blue one shade darker (it measured
4.3:1 on the paper), and in dark blue and red one shade lighter. The band floors
did not change. The same colours are used on the team pages and the home page
team stats. The career rankings phone cards keep their own copy of the Game
Win % colours, now with the same shades, so they read at 4.5:1 too.

**Side effects the user can notice.** None. Opening the standings changes
nothing, records nothing, and writes no snapshot.

## Edge cases

- **The sort is kept in the address, not in the browser.** Back and a reload
  keep it; a new visit to plain `/stats` starts at power score, descending.
- **The rank column does not sort.** The number in it is the row's position
  under whatever sort is set, so there is nothing of its own to sort by.
- **A team's own row is never highlighted.** The page works out which team the
  signed-in player belongs to and then does not use it.
- **Expanding a row on a desktop shows nothing.** It tints the row and that is
  all; the extra numbers exist only on a phone in compact view.
- **Division and overall rank can look contradictory** when sorting by a column
  the tiebreakers do not cover, because the bracketed overall rank comes from a
  differently-tied list. Teams tied on the sorted column keep power-score order.
- **A division named anything unexpected still gets a table**, headed
  "Unassigned" when a team has no division at all.
- **The leaderboard strip counts every team**, including teams with no matches,
  in its "N teams" label. Before any team in the league has played, the strip is
  not shown at all.
- **"No games yet" goes per division.** On the first league night one division
  can show its table while another is still listed in the "No games yet" block,
  until its first game is entered. While no division has games at all, the Division/All toggle and
  the phone's Compact/Detailed toggle and "Ranked by" picker are hidden: they would
  change nothing.
- **The Overall Power change column is blank for a team that has never been ranked and for a
  team that has not moved.** On purpose: a "0" on every unmoved row was noise.
  The **#** column still tells them apart for All teams by Power: it shows "0" for a team that has not
  moved and "-" for a team that has never been ranked.

## Open questions and verification

- **The signed-in user's own team is computed, passed through three components,
  and never used.** Either the highlight was lost or it was never finished.
  **May be worth treating as a bug rather than documenting.**
- **The matches used for streaks are fetched without a season filter.** The page
  relies on old seasons' matches having been moved to the archive table. If any
  remain, a streak can run across a season boundary.
- Not confirmed by hand: how often the trend arrows are actually non-blank, which
  depends on the weekly snapshot job having run.
- Not confirmed by hand: whether the page feels like it re-orders under the
  reader in practice after returning to the tab.
- Known, kept for now: the career rankings phone cards
  (`CareerRankingsMobileView.tsx`) colour Game Win % with their own copy of the
  colours. Since 2026-12-19 the copy uses the shared shades, so it reads at
  4.5:1 on the paper; it still breaks at 40 rather than 45.

Verified against `717rec` commit `ea5c8f4`, except the sorting and keyboard
behaviour above, which was changed after that commit — see
[B-34](../bug-triage.md#b-34-four-standings-columns-silently-sort-by-power-score-instead).
The scroll behaviour changed after that commit: a link now opens the new page at the top ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured in a real browser against fake data on 2026-11-05; see [navigation](../foundations/navigation.md#open-questions-and-verification).
The restore of the scroll position on Back changed again on this branch (not yet live), as part of the same follow-up ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured by script only, on 2026-11-06 (fake data, headless Chromium, dev server), and no person has run it by hand. `/stats` came back at the saved offset in 1 of 1 run after a team link and in 3 of 3 runs after the Schedule tab of the phone's bottom tab bar. The code before the change also gave 3 of 3 for the Schedule tab, so the 2026-11-05 top-bar result (back at the top after a top-bar link, though at 300 of 300px after a team page) did not repeat with the tab bar, and this test does not show the change on `/stats`; what differed is not known, because the real top bar was not tried. Safari, iOS and real phones were not tested.
The leaderboard title, the wrapping switch row, the scrolling Power Score help
and the 12-pixel win-loss chart labels came in the Wave 4 phone polish
(2026-11-10). They were measured in headless Chromium with fake data at 320 and
390 pixels and are pinned by tests.
The team links' spoken names and the light-theme band colours came in the Wave 5
phone polish (2026-11-10). axe found no name or contrast problem on `/stats` in
headless Chromium with fake data at 390 pixels, and tests pin both.
The light-theme Win % and SOS shades came in the Wave 8 phone polish
(2026-11-11). Tests pin the new class names.
