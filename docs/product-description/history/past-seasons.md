# Past seasons

## Summary

The history page is where the league's finished seasons are kept. It shows one
card per season, newest first, each carrying that season's champions, three
headline numbers, and — when opened — the full final standings split by
division.

Above the seasons sits the **League Record Book**, a closed panel with four
all-time records (see [The League Record Book](#the-league-record-book)).

It lives at `/history` and is open to everyone. Nothing on it can be changed by a
player. An admin gets one extra control inside an opened season: the ability to
move teams between divisions and reorder them, which is the only write this page
has.

The numbers here are frozen. An archived season's standings, power scores, and
strength of schedule do not move when the league later changes how those numbers
are worked out — except saving new Power Score weights in the Sandbox, which
recomputes every season, archived included. See
[`../foundations/seasons.md`](../foundations/seasons.md#what-frozen-means).

## The simple case

The user opens `/history` and sees a card headed "Loading historical data..." for
a moment, then a stack of season cards with the most recent at the top.

The cards sit under two headings: **Now playing** (the season the league is
playing, when there is one) and **Completed seasons** (every finished season).
A running season's numbers still move, so they never sit among the final ones.
A partly archived season whose playoffs are still open (`playoffs_active`)
stays under **Now playing** until its playoffs close.

Each card gives the season's name, the days it ran, and a line reading
something like "12 teams · 66 matches". The days are the season's own stored
start and end dates, printed like "APR 24 – JUN 5, 2025" (both years when a
season crosses New Year; "FROM OCT 1, 2026" when there is no end date yet).
Under that sit two small panels side by side: **Champions**, listing each
division's winning team with its record, and **Highlights**, giving Most Wins,
Best Power Score, and Most Game Wins. When one team led all three in a finished
season, Highlights says so in one sentence instead (2026-12-23): "Cuzzo's Clinic
led Fall 2026 with 15 match wins, 32 game wins and a Power Score of 85.3." The
team name in it is a link to the team's page (plain text for "Unknown Team"). A
tie for first in any of the three keeps the three lines, and so does a season that is still running or whose
playoffs are still open. On the Champions panel each team name is a
link to that team's page, except "Unknown Team", which is plain text because it
has no page. Under the champions, a **Playoff brackets** link opens that
season's list on the Playoffs page (`/playoffs?season=<id>`), where an Old format
bracket is listed with its note. A season with no champion gets no link. **A title in
doubt (2026-12-29):** when a champion's own playoff results deny the title (a final was
corrected after the season closed), the panel does not list that team. It says
"Competitive result under review", and the recap below shows "5-2 in the playoffs · Place
under review" with no rank, crown or medal. Nobody else is named champion. The editor
still shows the stored record, because that is what an admin corrects. When the record
and the results agree again, the place is back. The
three Highlights lines have no links.

**A result corrected after the season closed (2026-12-30).** The season's stored wins,
games and Power Score are then older than its results. The page checks every finished
season against the results, once the seasons are on the screen:

- Match wins, losses and games are counted again from the results, so **Most Wins**, **Most
  Game Wins**, the champion's record and the recap show the new count. That includes a score
  that changed with the same winner (2–1 to 2–0).
- The Power Score of a season cannot be worked out again here. When a corrected team could
  hold the first place, **Best Power Score** reads "Under review" and names nobody. The
  sentence for one team that led all three needs all three.
- When the results do not hold every match of a team, its wins are not counted, and Most
  Wins and Most Game Wins can read "Under review" too.
- In the recap, the corrected team keeps its stored Power Score, with a line under its name:
  "A result changed later. The Power Score is from before it.", or "This record is under
  review." when its wins could not be counted. SOS stays: a corrected result changes no
  opponent.
- Season Awards follows the same rules.

If the results cannot be read, the page shows the stored figures as before. The editor
always works on the stored rows. On 2026-12-30 all ten finished seasons agreed with their
results, so nothing reads "Under review" yet.

At the foot of every card is a strip reading **Full Season Recap**. Pressing it
slides open the final standings, one panel per division, ordered Competitive
first and Recreational last. The panels sit one above another in **one column at
every width**. Each panel is a table: rank, team, match record, win percentage,
game record, game win percentage, power score, and strength of schedule. Each
team name in a table row is a link to that team's page, except "Unknown Team",
which is plain text. The champion's row is tinted gold with a crown; the runner
up's is grey with a medal.

Pressing the strip again closes it. Nothing is sent to the league. The page does
remember which cards and panels are open, for this browser tab only, so the
browser's Back button brings them back open; see
[Leave without changing anything](#leave-without-changing-anything).

## The League Record Book

A closed panel above the seasons, headed **League Record Book**. Closed, it
reads nothing itself and is one row tall, so the season list never waits for it. The
reader presses it to open it. Its code loads only then (a separate download),
and so do the career totals the Standings career table already uses. The league's results
are one cached read set (kept 30 minutes): the seasons below read it after they load, to
check their figures (2026-12-30). The offseason edition of
[Insights](../stats/insights.md#the-offseason-edition) uses the same read set. A saved or corrected
score marks both out of date, like every other match-derived screen, so an
open book reads them again. It remembers being open
for this browser tab, like the seasons, so Back from a holder's team page
returns to it open. It has an address of its own, `/history#record-book`
([A link to the Record Book](#leave-without-changing-anything)). A failed read shows "The record book did not load." and
**Try again**. If only the career totals fail, the other three records stay.

A line at the top gives the coverage: "Across 10 completed seasons: Spring
2025 to Fall 2026." (with an active season: "Across 11 seasons, 10 completed:
..."). Each record then reads in one order: what it is ("Longest winning
streak in one season"), the record in words, large ("15 straight wins", "8
titles", "146 wins", "92.6 Power Score"), **every joint holder** (the team's
square mark, hidden from screen readers so the name is read once, and the
name), that holder's season or scope ("Fall 2025 · 15–1"), and one link to
check it (2026-12-21): titles and career wins go to the team's Career section
(`/teams/<id>#career`), and the Power Score goes to that season's card on this
page (`/history#season-<id>`). A team with no page gets no link. The streak's
check opens in place: a **See the season (N matches)** button (it says whether it is
open) lists the holder's whole season, every match in the order the record
counted it: the date without its weekday ("08.20.26"; a playoff match says
"Playoffs"), W or L, and the opponent. The
run is in bold behind an orange rule, and screen readers hear "Won", "Lost" and
"in the run". Matches that share one stored time are all listed; a loss among
them keeps them all out of the run. The list is built from the matches the
book already read, so it adds no read and always agrees with the record. The Power Score record keeps "Under current weights ·
completed seasons only" under its value. On a phone the four records are
ruled entries, one under the other. On a wide screen (1024 px and up) Most
championships is a full-width lead row (the holder right after the value, not
at the far edge) and the other three sit side by side, split by thin ink rules.

How each record is counted is not in the reading path: it sits in one closed
**How this is counted** panel at the foot (a button that says whether it is
open). It holds one entry per record: the playoff order, the tie and bye
rule, the same-time win and loss rule, that saving new Power Score weights
recalculates every season, that Hidden teams count, that career wins are the
team page's numbers, and to check the Power Score in the season's recap.

A holder is shown by the team's **current** name and links to its page by
team id (a renamed team keeps its records). A team with no team row left
shows "Unknown team" as plain text. Values are compared as stored, never as
rounded for display.

| Record                               | Value                                                            | Source and scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Shown with each holder                                                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Most championships                   | Count of titles                                                  | The champion flag on each team's stored season row (`team_season_stats.champion`): normally the same count as Championships on the team page. Every season, including a season that kept only totals. Hidden teams count. A title that the season's own playoff results deny is not counted (2026-12-29), here and on the [team page](../teams/team-details.md). While a title in doubt could change who leads, the record names nobody and says "Under review. A result changed after its season closed." (2026-12-30). When the leader is sure and only its own count is open, the record prints what it can be: "3 or 4 titles" (2026-12-31). | First and latest title season.                                                                                                                                     |
| Most career match wins               | Wins                                                             | The career rankings' numbers (Standings career table and the team page): every season, regular season and playoffs, Hidden teams included. A season with a corrected result is counted again from the results; when they do not give the figure and that team could lead, the record names nobody (2026-12-30).                                                                                                                                                                                                                                                                                                                                  | Career W-L.                                                                                                                                                        |
| Longest winning streak in one season | Wins in a row                                                    | Completed match rows, each match once: the regular season (`matches`, `matches_archive`; a match in both counts as `matches` has it) then the playoffs (`playoff_matches`, season from the bracket). A run never crosses into another season.                                                                                                                                                                                                                                                                                                                                                                                                    | Season, and where the run was played: regular season, playoffs, or regular season into the playoffs. See the season lists every match in order, the run is marked. |
| Highest season Power Score           | Stored score x100, one decimal, labelled "under current weights" | `team_season_stats.power_score` of a **completed** season: not the active season, and its playoffs are closed (`playoffs_active` false). A partly archived season with open playoffs can still move, so it does not count. Joint only when the stored values are equal: 92.61 and 92.64 both print "92.6" but are not joint. When a result was corrected after a season closed and a score of that season could be the highest, the record names nobody and says "Under review. A result changed after its season closed." (2026-12-30; the rule is in [Insights](../stats/insights.md#the-offseason-edition), "A record in doubt").             | Season and that season's W-L.                                                                                                                                      |

**Streak rules.**

- **Order.** The regular season reads by match date. The playoffs then read
  the play-in round, then the second play-in round (both are played before
  the bracket starts), then winners bracket, then losers bracket, then finals,
  each by round, then position. A team never goes back to the winners bracket
  after a loss, so for one team this is the order it played in. "Round, then
  position" alone is wrong: the finals restart at round 1, so a grand final
  would read before a semi-final. A reset final (finals round 2) is a real
  second match.
- **Same stored time.** Old seasons stored only the night, not the time slot,
  so two matches can share one start time. When a team won one and lost one at
  the same stored time, nobody knows which came first. Those matches count as
  **one loss**: a win at that time adds to no run. Wins that share a time with
  no loss all count. Without this rule, the live record's holders changed with
  an arbitrary order (checked 2026-12-19: 70 such team-times). **How this is
  counted** says so: "When a win and a loss share one recorded time, their
  order is unknown, so the run breaks there."
- **Ties and byes.** A tie (no winner) neither counts nor ends a run, like the
  Standings streak. A bye (a playoff row with no opponent) is not a match: it
  is dropped.
- **Coverage.** **How this is counted** names the first season with match rows. A season
  that kept only totals has no order, so it has no streak.

**Two records left out on purpose** (here, not on the page):

- **Most finals appearances.** It needs a reliable runner-up for every final.
  The stored runner-up flags are incomplete and in one season contradict the
  ranks (Summer 2 2025, Intermediate 1: the rank 1 team is flagged runner-up,
  and the champion is ranked 3). A count from them would be wrong.
- **Biggest upset.** It needs each team's rating **before** the match. The
  league stores only end-of-season Power Scores, and a weight save recomputes
  them, so any "upset" would be judged with hindsight.

On 2026-12-19 the live records were: Most championships 8, Cuzzo's Clinic;
Most career match wins 146 (146-26), Cuzzo's Clinic; Longest winning streak 15,
Cuzzo's Clinic, Summer 2 2026, regular season into the playoffs; Highest season
Power Score 92.6, Offdogs, Fall 2025, 15-1. An independent script with its own
logic gave the same four answers.

> **Technical note:** reads are in `src/services/history/RecordBookService.ts`
> (paged past PostgREST's 1,000-row cap, each in a unique order; no metadata,
> player or admin columns). The archived matches ask for their first two pages
> at once, as the full career read does, so the book waits one round trip for
> them, not two. Most career wins uses the Standings career table's read
> (`useCareerRankings` with `tableOnly`), which does not read the archived
> matches a second time; its career W-L equals the full read's
> (`tests/careerTablePath.integration.test.tsx`). The calculation is the pure
> `src/utils/history/recordBook.ts`, with a hand-worked test fixture.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading
    loading --> list : seasons arrive
    loading --> failed : the list cannot be read
    loading --> empty : there are no seasons
    list --> expanded : press Full Season Recap
    expanded --> list : press it again
    expanded --> editing : admin presses Edit Divisions
    editing --> editing : drag a team, rename or add a division
    editing --> saving : press Save Changes
    saving --> expanded : saved, then reloaded
    saving --> editing : the save is refused
    editing --> expanded : Cancel, confirmed
```

### Arrive

The page loads on its own, so there is a brief blank the first time in a session.
Then one request fetches every season's name, dates, active flag and playoffs
flag, ordered by start date with the newest first.

**Every season is listed, not only the archived ones.** The season the league is
playing right now appears at the top, under **Now playing**, with a green
**Active** badge. Finished seasons follow under **Completed seasons**, with no
badge: their Champions panel already says who won.

Each season card then fetches its own standings as soon as it appears —
**before** anything is expanded, and for every card on the page at once. Ten
seasons means ten requests on arrival.

> **Technical note:** those per-season requests are marked as never fresh, so
> they run again every time the page is mounted. Most of the app keeps data for
> five minutes; this page does not. See
> [`../foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md#how-long-data-is-kept).

While a card's standings are loading, its two summary panels are grey
placeholders. When they arrive, the "N teams · M matches" line appears with them.

Nothing is focused on arrival. Nothing is recorded beyond an ordinary pageview.

### Leave without changing anything

Nothing is sent to the league. The page remembers which seasons and divisions are
open, for this browser tab only.

> **Technical note:** the browser keeps this memory in the tab's session storage,
> so it goes when the tab closes.

**A link to one season** (`/history#season-<id>`, from Standings, a night of an old
season on the Schedule, the Playoffs archive's "Bracket record incomplete" note or a
Record Book link) scrolls to that season's
heading and focuses it, holds it there for a few seconds while the cards above
it load, and stops at the reader's first scroll, tap or key (2026-12-21). Back
returns to the spot, and the link, the reader pressed. That season's **Full Season
Recap is already open** (2026-12-24); the other seasons stay closed. A recap the
reader closed stays closed on Back and a reload; pressing the link again opens it.

**A link to the Record Book** (`/history#record-book`, from "Open the Record Book" on
Insights; 2026-12-30) works in the same way: the book is open, and its title bar is in view
and has the focus. A book the reader closed stays closed on Back and a reload, and a reload
keeps the reader's place on the page. `/history` alone opens with the book closed, as before.

**A link to one night of a season** (2026-12-29). The Schedule's link on a night of an old
season also names the night (`/history?night=2026-10-15#season-<id>`). Then that night's
results stand right under the season's name: "Thursday, October 15", "26 results", and one
line for each match by start time, the winner first ("Offdogs beat Cuzzo's Clinic 2–1"). A
press on the date closes the list. Back returns to that night on the Schedule, on the same
tab, with the same search and chips, at the same place, and with the focus on the link.

Each line is a link to that match: it opens [Compare](../teams/compare-teams.md) with the
two teams, the winner first, their match list open, and that one match marked. Back returns
to the line.

- A match against a team in a hidden division, or a team the season does not hold, keeps its
  line as "another team". With two such teams it has no line. Such a line has no link. Nor
  has a line with a team that is hidden today: Compare cannot show it.
- A result with no stored games, or with games that do not agree with the winner, reads
  "FINAL".
- A playoff match has no stored day. A playoff night reads "No regular-season results are
  stored for this night. A playoff night is in the playoff brackets."
- A failed read shows **Try again**. When the season itself did not load, no night shows.
- A night that is not a real day, or a night without a season, is ignored.

**Back, Forward and a reload keep them open.** Arriving by an in-app link to
`/history`, or by the top-bar menu, clears the memory first, so the page opens
fully collapsed.
A top-bar link is not Back. An address typed or bookmarked into the same tab is a
full page load, so it counts as a reload and keeps what the tab left open. With nothing remembered, a division still
starts closed on a phone and open on a wide screen. A wide window shrunk to phone
width still closes its divisions and remembers that they are closed; they stay
closed when the window grows back. A season or division left open appears at full
height, with no grow-in animation. A new tab has nothing remembered: season cards
start closed, and divisions start as described above. If the browser blocks or
breaks storage, the same defaults apply.

`/history` also remembers its **scroll position** and restores it when the user
comes back with the browser's back button — one of four routes that do (how it
works is in [navigation](../foundations/navigation.md#arrive)). The page jumps
straight to the saved spot, keeps it for up to three seconds while late content
settles, and stops at once if the reader scrolls. Measured 2026-11-06 on the dev
server with fake data in headless Chromium, going Back from a team page at 390
pixels wide: the position came back within 1 pixel in 10 of 10 runs with the page's
data already cached, and in 10 of 10 after the team page was reloaded, so that the
history page had to load its data again. On a slow phone (CPU slowed four times,
data delayed) it was 6 of 6. On the production build it was 10 of 10 and 10 of 10;
with reduced motion on, 5 of 5 and 5 of 5; at 1280 pixels wide, 5 of 5 and 5 of 5.
The same scripts before the fix gave 6 of 10 and 2 of 10 (production build 7 of 10
and 5 of 10), and 1 of 5 with reduced motion. The season and the division stayed
open in 10 of 10 runs in the earlier 2026-11-05 test; the open state is kept
separately from the scroll position. Two limits. Data that arrives after the
watch window (one quiet second, three at most) is not caught. And a link other than a team link, then
Back, was not tried on this page after the fix (the 2026-11-05 test, with such a
link, landed at the top). Safari, iOS and a real phone were not tested.

### Begin editing

There is no form here for a player. The two things that behave like beginning are
opening a recap and, for an admin, entering edit mode.

Opening a recap changes nothing outside the browser. With nothing remembered, on a
wide screen every division panel inside it starts open; on a phone every panel
starts closed and has to be tapped open one at a time. A panel is closed from the
first moment on a phone, so the recap never draws every team card and then folds
them away. A panel this tab left open (see
[Leave without changing anything](#leave-without-changing-anything)) comes back
open on Back, Forward or a reload, on a phone too.

An admin sees an **Edit Divisions** button at the top of an opened recap. Pressing
it replaces the read-only panels with a drag-and-drop board and a toolbar. The
toolbar reads "No changes" in green until the first change, then "N unsaved
changes" in amber. Nothing is written yet.

### While editing

In edit mode the admin can drag a team to another division, drag it up or down
within its division, rename a division in place, add an empty division, and
remove a division that has no teams left in it.

Each row shows the team's stored place: "#4", "T5" for a place that two or more
teams share, or a dash for no place. A crown or a medal sits next to the place,
not instead of it. The card under the finger shows the same.

A drop gives new places in both the division the team left and the division it
joined. A place is 1 plus the number of placed teams above it (1, 2, 3, 4, T5,
T5, T7, T7):

- **Teams that share a place keep sharing it.** Before 2026-12-26 any move
  numbered the division 1, 2, 3 and split every shared place.
- The moved team gets its own place. It never shares a place only because the
  two numbers were equal. Dropped **between two teams that share a place**, it
  joins them.
- A drop on a team with the same place changes nothing.
- **A team with no place never gets one from a drop.** It can change division,
  but moving it up or down does nothing.
- A drop into or inside a Hidden division keeps every stored place there. The
  division the team left still closes the gap.
- A gap in the stored places closes at the next drop that changes that division.
- The champion and runner-up marks never change here.

Removing a division that still holds teams is refused with a red toast reading
"Can't remove this division — Move all teams out of this division first."

A **Reset** button appears next to Cancel as soon as there is a change. It
discards every local change at once and asks nothing.

Nothing the reader opens or closes changes the URL. A link can name one season, and
its recap then opens (see
[Leave without changing anything](#leave-without-changing-anything)); an opened
division and edit mode cannot be linked to or bookmarked. What the tab
left open is kept in this tab's memory, not in the address, so it cannot be shared.
Edit mode is not remembered at all. Closing the recap while editing only puts the board
out of sight: open it again and every edit is still there (2026-12-27; before, closing it
lost them with no warning).

### Submit

**Save Changes** sends only the teams whose division or rank differs from what was
loaded. They go in groups of ten, and each team is written twice: first to the
archived team record, then to the season's standings. While the save runs the board is
dimmed and locked, so no drag can be made that the save would miss (2026-12-26).

On success a toast says "Changes saved — Successfully updated N teams", the
season's standings are fetched again, and the board returns to the read-only
panels.

Some teams can be saved when others are not. A red toast then says "2 of 5 teams not
saved", names those teams, gives the reason, and says to press **Save Changes** again.
The standings are fetched again and the board stays open. **Every** team of that save stays
in the count, also the ones that were saved: a swap is one write per team, so one half of
it can be stored alone. That holds when the connection drops and the fetch fails too.
There are two ways out, and both write all of those teams again:

- **Save Changes** finishes the new order.
- **Reset, then Save Changes** goes back to the order before the failed save (2026-12-27;
  before, Reset went back to the half-saved order, with two teams in one place). A place
  that two teams really share stays shared. A team outside that save keeps the place the
  league has now, also when another admin moved it.

Until one of them works, **Cancel** warns that some teams can be half saved.

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Changed while editing                                                                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role (visitor, player, admin)           | Visitors and players see the same read-only page. Only an admin sees the Edit Divisions button inside an opened recap.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Losing admin leaves the board on screen; the save then fails and reports the refusal. Gaining admin does not add the button until the page is re-rendered.        |
| The record's state                                 | A finished season gets no badge. A season with no standings at all shows no summary panels and no team or match count. If it is not the active season, its opened recap reads "No standings recorded for this season".                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | An admin editing one season's divisions does not affect any other card.                                                                                           |
| The season's state (active, archived, playoffs on) | The active season shows a green **Active** badge and, if it has no standings yet, its recap reads "Season in progress – check back later". Archived seasons show their frozen numbers. A season with open playoffs sits under **Now playing** but has no **Active** badge.                                                                                                                                                                                                                                                                                                                                                                                                                       | A season being archived elsewhere does not reach this page until it is loaded again.                                                                              |
| Viewport                                           | In an opened recap the division panels sit one above another in one column at every width. (From 1024 pixels wide they used to sit in three columns, which cut off Power and SOS. The change's own measurement found 0 of 4 tables scrolling sideways at 1024, 1280 and 1536 pixels.) With nothing remembered, on a wide screen every division panel starts open, the standings are a table, and a Season Awards strip appears at the foot. On a phone the panels start closed, each team is a card with a power score dial and, for a team with a playoff rank, a small "#N", the awards strip is **not rendered at all**, and a season card's months sit under its title instead of beside it. | A wide window shrunk to phone width closes every division panel and remembers that they are closed. They stay closed when the window grows back.                  |
| Keys the form honours                              | Tab reaches every season's Full Season Recap strip, and Enter or Space opens it. Each team name on the Champions panel is a Tab stop too. Inside a recap, Tab reaches the small chevron beside each division name and, in an open division, each team name link, in rank order, between the division chevrons. It does not reach the division name itself. A team link shows a focus ring and is underlined only on hover. The chevron is named "Toggle _division_ teams" and reports whether the panel is open.                                                                                                                                                                                 | In edit mode, Enter saves a division rename or a new division name and Escape cancels it. Dragging by keyboard is wired up but not documented anywhere on screen. |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | While editing or submitting                                                                                                                                                                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on the read-only page and Escape does nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Escape closes a division rename box. The toolbar's **Cancel** asks "You have unsaved changes. Are you sure you want to cancel?" through the browser's own confirmation box, and discards everything if confirmed. Neither can stop a save already sent. |
| In-app navigation away, or switching tab within the page    | Nothing is lost. Which cards and panels were open is remembered for this tab. It comes back on Back, Forward or a reload, and is cleared by a return through an in-app link.                                                                                                                                                                                                                                                                                                                                                                                            | The app asks "You have unsaved changes to this season. Leave and lose them?" (2026-12-27; before, no warning). A save already sent still lands, unseen.                                                                                                 |
| Browser back or forward                                     | Returns to the previous page. Coming back to this page with Back or Forward keeps the open seasons and divisions open. The page restores its scroll position too: in a script on 2026-11-06 (dev server, fake data, headless Chromium, 390 pixels wide; nobody by hand), Back from a team page brought it back within 1 pixel in 10 of 10 runs with the data cached and 10 of 10 after the team page was reloaded (see [Leave without changing anything](#leave-without-changing-anything) for the limits). A top-bar link to the page is not Back: it opens collapsed. | Same question as navigating away. Edit mode is not kept.                                                                                                                                                                                                |
| Reload, or the tab closed                                   | The page rebuilds itself: every season fetched again. A reload keeps the open seasons and divisions open, in the same tab. Closing the tab forgets them, and a new tab has nothing remembered, so its season cards start closed.                                                                                                                                                                                                                                                                                                                                        | **Every unsaved change is lost.** A save already sent may have landed; after reloading the standings themselves are the only evidence.                                                                                                                  |
| Network lost mid-request                                    | The season list fails and the whole page becomes "Failed to load season history". That happens only when the list never loaded: a later refresh that fails keeps the seasons on screen (changed 2026-12-19). A single card failing shows its own error inside the opened recap, with a **Try Again** button.                                                                                                                                                                                                                                                            | The save fails and the red "N of M teams not saved" toast gives the reason. Nothing is queued and nothing is retried.                                                                                                                                   |
| The request fails or times out                              | The season list is retried once. A single season's standings are retried **twice**, a second apart, before the card gives up.                                                                                                                                                                                                                                                                                                                                                                                                                                           | The save is not retried. Changes stay on screen for the admin to press Save again.                                                                                                                                                                      |
| The session expires                                         | No effect. Everything on this page reads public data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | The save is refused by the database and the refusal is shown. The board keeps the changes, so pressing Save again after signing back in works.                                                                                                          |
| The same record changed in another tab, or by another user  | No effect until something causes a refetch. There is no realtime here, so another admin's rewrite of a season is invisible.                                                                                                                                                                                                                                                                                                                                                                                                                                             | **The two admins' last save wins, silently.** Nothing warns that the standings were rewritten under the board, and the board still holds the version it loaded.                                                                                         |
| Browser autofill or a password manager writes into the form | No effect. There are no fields on the read-only page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | The division name and rename boxes are plain text inputs and could be filled, but nothing marks them as a name or address, so in practice nothing offers to.                                                                                            |
| The window loses focus                                      | No effect. Nothing polls and nothing refetches on this page from focus alone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | No effect. A save in flight continues.                                                                                                                                                                                                                  |

After any interrupt the page is exactly what the database holds. Nothing about an
unsaved drag survives leaving, so the app asks first. Which cards and divisions are open does survive
Back, Forward and a reload, in the same tab only.

## Interactions with other systems

**Permissions and roles.** Reading needs nothing at all. Editing divisions is
admin-only, and the button is simply absent for everyone else. The database
enforces the same rule separately, so an admin flag lost between the page loading
and the save landing produces a refusal rather than a hidden button. See
[`../cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** This is the one page that is _not_ scoped to the active
season: it names every season explicitly and shows them all at once. The active
season is included, which is surprising on a page called Season History.

**Validation and error display.** Only two rules exist, both on division names: a
name cannot be empty and cannot repeat an existing name, compared without regard
to capitals. Both show a red line under the input. Nothing validates a drag.

**Unsaved changes.** The toolbar's Cancel button, a link to another page (also a team name
or **Playoff brackets** on any season card), Back and Forward all ask first,
in the browser's own confirmation box. Reloading or closing the tab raises the browser's
own warning (2026-12-27; before, only Cancel asked).

**Optimistic updates and rollback.** Drags are applied to the board immediately,
but that board is a working copy, not the saved record. A failed save leaves the
working copy as it was; the count of unsaved changes says how many teams are left.

**Realtime.** None. No subscription is opened anywhere on this page.

**Offline.** The page cannot load and a save cannot be sent. Nothing is queued.

**Toasts and notifications.** Four: "Changes saved", "Nothing changed", "Cannot Remove
Division", and "Update Failed". Up to three at a time, as everywhere. See
[`../foundations/messages-to-the-user.md`](../foundations/messages-to-the-user.md#toasts).

**URL state.** One season, when a link named it (`#season-<id>`): its recap opens. One
night of that season (`?night=<yyyy-mm-dd>`): its results show.
Not a card opened by hand, not a division, not edit mode. A plain
link from within the app to `/history` opens on a fully collapsed page. The open
cards and panels are kept in this tab's memory instead, and come back
only on Back, Forward or a reload.

**On a phone.** The "Season History" title lines up with the season cards, 12
pixels from the screen edge, the same as every other page (since 2026-12-23; 20
before). The page has no breadcrumb: the menu already marks History.
On a wide screen it lines up with them too. With nothing remembered, division
panels start closed; one this tab left open stays open. Standings become stacked cards with
a power score dial and a four-cell grid of Win%, SOS, Games, and Game%. A team's
name wraps onto up to two lines on its card, and its record stays on the right.
The name is a link to the team page, and its tap area is 44 pixels high. A team
named "Unknown Team" (an empty name from the database) is plain text, because it
has no page. On the Champions panel the name is a link too, also with a 44-pixel
tap area; the rows there are 14 pixels apart so two areas meet without
overlapping (they were 6 pixels apart with a 27-pixel area). A card also shows a small muted "#N" to the left of
the logo for any team with a playoff rank, except a crown with rank 1 or a medal
with rank 2, because the icon already says it. A screen reader reads it as
"Playoff rank #N". It is the same number as the Rank column on a wide screen; in
the change's own dev-server check with fake data it matched for all 66 teams in 3
seasons. A team with no playoff rank shows
nothing here, where the wide screen shows a dash.
The Season Awards strip is hidden entirely, so three numbers a desktop user sees
are missing. On a season card the months sit under the season name, so the name
keeps its width; from 768 pixels wide they sit beside it. The Full Season Recap
strip is 44 pixels high at every width (2026-12-21; it was 41 from 768 pixels
wide). In edit mode, once there
is a change, the Reset, Cancel and Save Changes buttons wrap onto a second line
when they do not fit below 640 pixels wide, so Save Changes stays on the screen.
From 640 pixels wide they stay in one row. The grey hint "Drag teams between
divisions to reorganize" shows only from 1024 pixels wide, where it fits on one
line. Below that the toolbar holds the status badge and the buttons, so Save
Changes stays inside it.
Dragging in edit mode needs a
press-and-hold of about a fifth of a second before it starts, so a normal swipe
still scrolls.

**Accessibility.** The recap strip is a real button and reports whether it is
open. A division header is **not**: it is a plain container with a click handler,
and the only focusable thing in it is the small chevron beside the division name.
The chevron is a real button. It is named "Toggle _division_ teams" — for example
"Toggle Competitive teams" — and the name stays the same whether the panel is
open or closed. It reports open or closed separately. A keyboard user can open a
division by landing on that chevron. The division name itself cannot be focused,
and the rest of the header answers only to a click or a tap. Opening a recap
moves no focus and announces nothing.

A team name is an ordinary link, named by its own text, and a normal Tab stop. It
shows a focus ring, and it is underlined only on hover. In an open division the
team links come in rank order, between that division's chevron and the next one.
The tap area is 44 pixels high on phone cards, on desktop table rows and on the
Champions panel. "Unknown Team" is not a link.

In an opened recap the crown and the medal are hidden from screen readers. The
champion's row and the runner-up's row carry the word "Champion" or "Runner-up"
instead, which only a screen reader reads. Nothing changes on screen. This holds
for the phone cards and the desktop rows. The coloured Win% and Game% figures and
the champion's crown were changed to read at 4.5 to 1 or better: darker green,
orange and amber in the light theme, and lighter blue and red in the dark theme.
The ratios were measured when the change was made. The desktop rows use the same
colours. The SOS figure and the power score dial were not changed. On the cream
paper (2026-12-19) the Win% and Game% figures take one shade darker again in
light (green, blue, orange and red), the same shades as the shared Win % colours,
so they read at 4.5:1 on the paper.

**Side effects the user can notice.** Saving a division change rewrites both the
season's standings and the archived team record behind them, so a team's division
label changes anywhere else that reads the archive. Nothing else on the site
moves; power scores and records are untouched.

## Edge cases

- **The active season is on the history page.** The list is not filtered to
  archived seasons, so the current one appears at the top with a green badge. If
  it has no standings recorded yet, opening its recap reads "Season in progress –
  check back later".
- Resolved: **"Learn how seasons work" went nowhere.** The link on the empty state
  pointed at `/rules`, which is not a route in this app, and it was a plain
  anchor, so it reloaded the browser onto the not-found page. Fixed — see
  [B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips). It goes to `/help`
  now, through the router rather than a full page load.
- **Hidden teams still count as matches.** Teams in a division named "Hidden" are dropped
  from the division panels, the team count, Highlights and Season Awards (the last two since
  2026-12-30; before, "Most Wins" could name a team that stands nowhere below it). They are
  still included in the match count.
- **The match count is a halved total.** It adds up every team's wins and losses
  and divides by two. A match recorded as a tie counts as neither, so tied matches
  are missing from the total, and hidden teams inflate it.
- **A past season with no standings says so.** The card has no summary panels and
  no team or match line, and its opened recap reads "No standings recorded for
  this season". It used to open to a blank strip that looked broken. The same
  words appear for a past season whose teams are all in a hidden division; that
  card still shows its summary panels and a match count, because both include
  hidden teams. An admin still sees the Edit Divisions button above the message.
  The active season keeps "Season in progress – check back later", and a failed
  load keeps its error with Try Again.
- **Long names wrap, then are cut.** On a season card, a champion's name and a
  highlight name wrap onto up to two lines (the number after a highlight name is never cut), and the record and division line
  under a champion wraps onto up to three, so "Intermediate 1" and
  "Intermediate 2" stay different. A longer text is still cut with an ellipsis.
  This holds at every width. On the phone cards of an opened recap a team name
  follows the same rule, with two lines.
- **The rank column is the playoff finish, not the standings position.** Teams
  with no playoff rank sort after those that have one, ordered by match wins, and
  show a dash. A place that two teams share reads "T5". A team that played in the
  playoffs of a closed season but has no stored place also gets the line "3-2 in
  the playoffs · Place under review" under its name. A phone card shows the same number as a small "#N" to the left of
  the logo, except a crown with rank 1 or a medal with rank 2, where the icon says
  it. A phone card with no playoff rank shows nothing, not a dash.
- **Divisions the app does not recognise sort last**, in the order the database
  returned them. A team with no division at all is grouped under "No Division".
- **A season with more than thirty teams in one division** switches that division
  to a windowed list that only draws the rows on screen. Browser find-in-page then
  misses the rest.
- **A part-saved edit is possible.** Changes go in groups of ten and each team is
  written separately. If one team or group fails, the later groups are still tried.
  The toast names the teams that were not saved. All teams of that save stay in the
  toolbar's count until a save works for every one of them; saving a team again
  changes nothing.
- **Adding an empty division and pressing Save reports "Nothing changed"**, because an
  empty division has no team to write. The division vanishes on the next load.
- **Power score is shown as a number out of 100** here, converted from the stored
  fraction. Two seasons' figures are not necessarily comparable; see
  [`../stats/power-score.md`](../stats/power-score.md).

## Open questions and verification

- **The page fetches every season's standings on arrival, whether or not the
  season is opened.** With enough seasons this is a large number of requests for
  data most users never look at, and none of it is cached between visits. **May be
  worth treating as a bug rather than documenting.**
- Open: four routes run scroll restoration (`/teams`, `/stats`, `/history`,
  `/insights`), as [`foundations/navigation.md`](../foundations/navigation.md#arrive)
  now says. For `/history` the open seasons and divisions come back open on Back
  and reload, and since the fix on this branch (not yet live) the scroll position
  came back too, in every scripted run on 2026-11-06 except the late-data stress run (see
  [Leave without changing anything](#leave-without-changing-anything) and HIST-12).
  The scripts did not scroll the team page, and nobody has run it by hand. Not tested: Safari, iOS, a real phone, and a link other than a team link, then Back.
- Not confirmed by hand: whether opening a division from its chevron by keyboard
  works in practice, or whether the press is swallowed before it reaches the
  header that handles it. A test shows that a click on the named chevron reaches
  the header and flips the panel. No one has pressed it with a keyboard in a
  browser.
- Not confirmed by hand: the History phone polish, which is described in the
  passages above on the phone start state, the chevron, the empty past season, the
  season card layout, the wrapped names, the colours and the edit buttons. It was
  read from the code and its tests, and from the change's own measurements. Between
  640 and about 669 pixels wide (a small phone on its side) Save Changes used to run
  up to 30 pixels past the toolbar and was cut off. The drag hint is now hidden below
  1024 pixels wide (from 700 to about 900 it wrapped to two to four lines), and a
  desktop browser window with fake data measured no pixel past the toolbar from
  640 to 768 pixels in small steps, and at 1024 and 1280. This
  document has not checked it on a real device.
- Not confirmed by hand: the one-column layout, the team-name links, the phone
  "#N" and the remembered open state. They are described from the code, its tests
  and the change's own measurements on the dev server with fake data. Not
  verified: a real phone, and the league's real data. The Tab order of the team
  links and the "Unknown Team" case (a plain name, not a link) were checked the
  same way, on the dev server with fake data. What a screen reader says for a
  link was not checked: only the accessible name was read from the page.
- Not confirmed by hand: what the drag-and-drop board does on a phone in practice,
  and whether the press-and-hold delay is long enough to avoid fighting the scroll.
- Not confirmed by hand: whether an admin editing a season while another admin
  edits the same season produces any visible sign of the collision.
- Not confirmed by hand: how long the whole page takes to settle when the league
  has many seasons.

Verified against `717rec` commit `ea5c8f4`.
The scroll behaviour changed after that commit: a link now opens the new page at the top ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured in a real browser against fake data on 2026-11-05; see [navigation](../foundations/navigation.md#open-questions-and-verification).
The History phone polish changed the passages on the phone start state, the division chevron, the empty past season, the season card layout, the wrapped names, the colours and the edit buttons after that commit.
The History page then changed again: an opened season is one column at every width, every team name is a link (not "Unknown Team"), a phone card shows the playoff rank as "#N", and the page remembers which seasons and divisions are open for Back, Forward and a reload. This changed the passages on the simple case, leaving the page, beginning, the viewport and keys rows, back and reload, URL state, on a phone, accessibility and the rank column. The scroll restore on Back then changed on this branch (not yet live): it is no longer best effort, and the passages on leaving the page, Back or Forward and the open questions say what was measured on 2026-11-06.
The History edit toolbar then changed: below 1024 pixels wide the drag hint is hidden, so Save Changes no longer runs past the toolbar at 640 to 669 pixels (commit `ce136a4`) and the hint no longer wraps to several lines from 700 to 900 (the fix for the PR 1730 review). It was measured in a desktop browser window against fake data, not on a real phone or tablet.
The League Record Book was added on 2026-12-19 (Summary and [The League Record Book](#the-league-record-book)). Its live values were checked against the league's real public data, not by hand on a phone.
The season cards then changed on 2026-12-19: they sit under Now playing and Completed seasons, print the season's exact stored dates instead of months, and link to the season's playoff brackets under the champions (the simple case and Arrive).
A link to one season then changed on 2026-12-24: that season's recap opens at once (leaving the page, while editing and URL state).
The division editor then changed on 2026-12-26: a drop keeps shared places, and each row shows the stored place (while editing). It was checked with automated tests, not by hand.
The division editor then changed on 2026-12-27: it keeps its edits when the recap is closed, asks before the page is left, and Reset undoes a half-saved move (submit, cancel and interrupt, unsaved changes). It was checked with automated tests, not by a real admin save.
A link to one night was added on 2026-12-29 (leaving the page and URL state). It was checked in a desktop browser against test data, not on a real phone.
