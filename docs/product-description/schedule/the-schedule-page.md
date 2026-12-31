# The schedule page

## Summary

The schedule page is where anybody finds out who plays whom, when, and how it
went. It is one route, `/schedule`, open to everyone including visitors, and it
holds three views of the same league night behind three tabs: **Timeslots**,
**Upcoming**, and **Completed**.

It is a reading page. Nothing on it is a form. The only writes it can start
belong to an admin — editing or deleting a match — and they happen in dialogs
that this document hands off to [`admin/build-the-schedule.md`](../admin/build-the-schedule.md).
One match inside a list is owned by [`a-match-card.md`](a-match-card.md); the
Timeslots tab is owned by [`timeslot-preferences.md`](timeslot-preferences.md).

The page shows only the **active season**. There is no season picker. When there is
no season to show, a notice under the tabs says why (see
[When no season runs](#when-no-season-runs)).

## The simple case

**Changed 2026-12-22 (Doug):** the league night comes first, then the member's
own matches, then the tools. Every tab shows **one night at a time**, on a phone
and on a wide screen.

A player opens `/schedule`. At the top is the **night band**, a navy block that
says which night is on screen: a label ("Tonight"), the date ("THU 12.17"), an
arrow on each side of it, **Change date**, and when the matches last arrived
("Updated 7:45 PM") with a refresh button.

The page opens on **the next Thursday**, or today if today is Thursday. If that
date has no matches, it opens on **the most recent night
that was played** instead — or, before a season starts, to the next night
scheduled. On a league night itself (Thursday) the order flips to the next
scheduled night rather than last week's results. A night whose timeslots are
posted but whose matches are not yet created counts as a known night the page can
stay on. Between seasons, with a known next start, the page opens on the **first day of
the next season** instead (since 2026-12-30; see
[When no season runs](#when-no-season-runs)). **Every visit with no date in its address opens this way**, also when
the reader presses Schedule while the page is already open.

The label comes from the nights the page knows (nights with matches or posted
timeslots). It is empty until they have loaded, and when one of those two reads
failed, because the page would then guess:

| The night on screen                   | Label             |
| ------------------------------------- | ----------------- |
| Today, and it is a known night        | Tonight           |
| Today, and nothing is known           | Today             |
| The first known night after today     | Next league night |
| The last known night before today     | Last league night |
| Any other known night                 | League night      |
| Any other day, picked in the calendar | No league night   |

The first day of the next season has its own label, "Next season starts at Marion Court",
until its timeslots are posted.

Under the band, a signed-in member with an approved team sees **Your night**:
their team's matches on that night by start time, each with its result, or with
**Score** when they may score it. A visitor sees nothing there. See
[Your night](#your-night).

Next comes the row with the three tabs and one filter button. It stays at the top
of the screen while the list scrolls. Each tab shows its name only, with no icon.
The button opens a small pop-up with the search box, the division chips
(**All** and one per division) and, for a member, the **My team** chip.

The page picks the tab from what **that night** holds, not from the season:

- A past night opens **Completed** if it has results, else **Upcoming** if it has
  matches, else **Timeslots**.
- Today or a later night opens **Upcoming** if a match still needs a score, else
  **Completed**, else **Upcoming** (only called-off matches), else **Timeslots**.

A link to one match comes first (Doug, 2026-11-10): it opens the night and the
tab that hold that match (see **URL state**).

Inside a tab, matches are grouped by start time — "7:00 PM", with a count badge —
and inside that sit the match cards. The first time group is open. The others are
closed, except the group that holds a match named in the address (`#match-<id>`).
The date is not printed again above the list; the band says it.

**Every matching night shows when there is a search or My team is on.** Then the
list has a date heading per night, oldest first on Upcoming and newest first on
Completed. The first night is open, and so are today and the night in the band. A
division alone stays on the one night.

An empty tab names the night:

| The night                                | Message                                          | Button                                       |
| ---------------------------------------- | ------------------------------------------------ | -------------------------------------------- |
| Upcoming, and every match has a result   | "No matches left to play on THU 12.17"           | View Completed                               |
| Completed, and no match has a result yet | "No results yet for THU 12.17"                   | View Upcoming                                |
| No matches yet, but timeslots are posted | "Match-ups for THU 12.17 are not posted yet"     | View Timeslots                               |
| The same, on a night that is over        | "No matches on THU 12.17"                        | View Timeslots                               |
| The same, on a night of the playoffs     | "No league matches on THU 11.19"                 | View Timeslots                               |
| The same, on a night of an old season    | "October 15 results are in Fall 2026 history"    | View October 15 results, then View Timeslots |
| No matches and no timeslots              | "Nothing scheduled for THU 12.17.26"             | The last played night and the next one       |
| No matches, and the timeslots failed     | "We couldn't load the timeslots for this night." | Try again                                    |

A button shows only when that tab has something for the same night. On a playoff
night, today or later, the line under the title says "Playoff match-ups are on the
Playoffs page."

On a night of an old season the words and the button come from the same answer
(since 2026-12-30; before, the page said "No results here" above a button to the
results). With results, the line under the title counts them: "This night has 26
results." While the page looks, it says "Looking for the October 15 results". When
the read fails, or waits for a signal, it says "The October 15 results could not be
checked". With no stored result (a past playoff night), or when the page could not
read which season runs, it says "No results here for THU 11.19" and "Past seasons
and playoffs are not on this page."

**View October 15 results** opens the season of that night on the
[History page](../history/past-seasons.md), with its recap open, and the results of the
night on screen right under the season's name (since 2026-12-29; before, the night was
lost). When that night has no stored regular-season result (a playoff night), or while the
page looks for them, the link reads **View Fall 2026 recap** and goes to the same place. It
names the newest season that
started on or before the night. The end date is not used: playoffs can run on after
it. When that season is active or still in its playoffs, when no season is found, or
when the seasons did not load, only **View Timeslots** shows.

A night with nothing names the next league night. When there is none, it says "No
more league nights are on the schedule yet." only when the page knows that: in the
playoffs, or when a read failed, it says "This night has no matches and no
timeslots."

### When no season runs

**Added 2026-12-22.** Starting the playoffs ends the active season, and its matches
leave this page. So the first thing under the tabs is then one notice:

| The league                  | Notice                                                                     | Link             |
| --------------------------- | -------------------------------------------------------------------------- | ---------------- |
| The playoffs are on         | "Playoffs are on". The match-ups and the results are on the Playoffs page. | Go to Playoffs   |
| No season and no playoffs   | "Between seasons". "The next season starts Thursday, January 7."           | See past seasons |
| A season runs, or not known | None                                                                       |                  |

- **The next season comes first (since 2026-12-30).** Between seasons, a visit with no
  date and no match in its address opens on the first day of the next season. The band
  reads "THU JAN 7" and "Next season starts at Marion Court". Before, it opened on the
  last night played, with its old times open, and those looked like the times of the
  new season.
- The old night is then one block in all three tabs: "Last league night · Nov 19", with
  **See November 19 timeslots**. No old time or team shows before that tap. The tap
  opens that night, and the right arrow goes back to the first day.
- As soon as timeslots are posted for today or later, the page opens on the first of
  those nights and shows them.
- The page opens on the last posted night, as before, when the next start is not known,
  when the season could not be read, and during the playoffs. A date in the address
  always stays. When the list of posted nights cannot be read, the first day of the
  season shows without the old night.
- The **Between seasons** notice goes away once a night after today is known (a
  match or posted timeslots).
- The date is the first day of the next season when an admin has made that season
  active already. Else it is the same date that the Join page shows. When that day
  is over, only the sentence with the date is left out. The notice stays.
- On the first night of the next season, posted timeslots say that the match-ups are
  still to come, also when no admin has made that season active yet.
- When the next season is made active while the playoffs still run, the playoffs
  notice stays until they are finalized, or until the first day of the new season.

**Old matches with no score stay easy to find.** Under the Upcoming list one line
reads "2 other matches still need a score" when matches on other nights are
overdue (more than sixteen hours after their start). It goes to the oldest of
those nights and stays on Upcoming. The page then scrolls up to the date in the
band, and the focus goes there too, so the reader sees that the night changed. A match that waits for an admin to
confirm its live result is not counted, because it has a score.

**Every date and time is the league's, in Eastern time (America/New_York)**, for
every viewer (Doug, 2026-12). A match is filed under the night it is played in
Eastern, and its time group is its Eastern start time: a 9:00 PM Thursday game
shows under Thursday in "9:00 PM" for a viewer in Los Angeles, London or Tokyo
too. "Today" ("Tonight" in the band, the first selected Thursday,
"Watch live") is today in Eastern. A `?date=YYYY-MM-DD` link
names an Eastern league night and opens on that night everywhere. Times are
still stored in UTC; only what is shown changed.

Typing in the search box narrows the season's list to matches whose team name
contains what was typed. On Timeslots it narrows the night on screen to the teams
whose name contains it.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : open /schedule
    loading --> failed : the matches could not be fetched
    loading --> reading : matches arrive, a tab is chosen
    failed --> loading : press Try Again
    reading --> reading : change tab, search, expand a group
    reading --> reading : pick another night (keeps the tab if it can)
    reading --> dialog : an admin presses Edit or Delete on a card
    dialog --> reading : the dialog is closed or the write finishes
```

### Arrive

The page fetches every match in the active season, with both teams' details
joined. It reads them a thousand at a time until a short page comes back, so a
season larger than one response can hold is not quietly cut off. Until they land,
the page shows the band and the same tab row as the loaded page, with greyed card
outlines under it. The page also waits for the posted nights when it needs them to
choose the night, so an empty Thursday never shows first. With no matches at all it
also waits until it knows why: it reads the season, then the playoffs, and between
seasons the posted nights. In a season there are matches, so it never waits for
those. The band keeps its height: on a narrow phone "Updated" and the time stand on
two lines.

**Until the page knows which night it opens on, the band prints no date** (since
2026-12-30). The space of the date stays empty and the arrows are faded; Change date
works. Before, it printed the next Thursday, and then another night a moment later. A
night that the address names is printed at once. When the matches cannot be read, the
band prints the next Thursday, as before.

In a browser with a saved sign-in the place of **Your night** (two rows) is held
from the first paint. For a member with two matches nothing moves when the data
arrives. The list still moves in these cases, once:

- The member's team has one match: on a phone the place gets one row shorter.
- It has no match row yet: the two rows become one line (about 71 pixels on a
  390-pixel phone).
- The reader has no approved team, the saved sign-in has expired, or the night
  has nothing to say: the place goes away.

If the fetch fails, the whole tab area is replaced by a card headed "Loading
schedule" that shows **the actual failure message** and a Try Again button. This
is unusual for 717rec and better than the generic sentences used elsewhere; see
[`foundations/messages-to-the-user.md`](../foundations/messages-to-the-user.md).

Two things are decided at arrival and never re-decided:

- **The selected date** starts at the next Thursday, because league night is
  Thursday, and moves on if that Thursday turns out to be empty — to the next
  scheduled night on a league night itself, otherwise to the last night
  played. A night whose timeslots are posted but whose matches are not yet
  created counts as a known night too. That correction happens **once**,
  for each visit, when the matches and the posted nights have arrived, so it can
  never override a date the player picks. When the posted nights cannot be read,
  the matches alone decide it, but on a Thursday with no match the page stays on
  today: the timeslots may be there.
- **The tab** starts from `scheduleActiveTab` in session storage, then is
  overwritten by the rule above once the matches have loaded. If the page then
  moves to another night, it picks again for that night. Coming Back (or Forward)
  to the page, the stored tab stays instead (since 2026-12-19): the reader returns
  to the tab they left. A reload counts as coming back too. The tab is kept with that
  step of the browser history (since 2026-12-29), so a later visit to the Schedule
  on another tab does not change it. A page opened from a link that names a night
  keeps the tab too, once the reader has tapped one. Before that, a reload picks the
  tab again.

**Nothing is written by arriving.** No draft, no record that the page was opened
beyond an ordinary pageview.

### Leave without changing anything

The chosen tab is kept in session storage and with that step of the browser history. Back
and Forward return to it, and the link the reader pressed has the focus again, also after
a reload on the page in between (2026-12-29). Coming
back any other way, the page shows it until the matches arrive and then picks a
tab for the night it opens on, as on arrival.
The time group the reader opened last on the selected night is in the address
(`slot`), so Back opens it again beside the first one; every other expanded
group is thrown away. The search text, the selected date and
the chips are in the address (see **URL state** below): the browser's Back button
brings them back, and so does a reload. The Schedule link carries no parameters. It
gives the night and the tab a new visit opens on, no search and the All chip
pressed, from another page and from the Schedule itself. From another page only
the first time group is open.

### Begin editing

There is nothing to edit. The page's controls change what is shown, not what is
stored.

### While editing

These controls change the view.

**The arrows.** They go to the known night just before or just after the one on
screen, so a week with no league is skipped. While a season is active, the left
arrow stops at the first night of that season. At an end the arrow is faded and
does nothing. A screen reader hears where it goes: "Previous league night,
Thursday, December 10".

**Change date.** It opens a month picker with no limits. A dot marks each known
night, and a screen reader hears "league night" on it. The picker opens on the
month of the night on screen. Picking a day closes it at once. Pressing the day
that is already selected also closes it and changes nothing. Escape, or a press
anywhere outside it, closes it too.

**A night picked by hand keeps the tab** when that tab has something for the new
night. When it has nothing, the page picks by the rule in
[the simple case](#the-simple-case). A reader on Timeslots also stays there when
the list of posted nights could not be read: the night may have timeslots. A score that arrives while the reader stays
on a night never moves the tab.

**The filter button.** On a phone it is an icon; on a wide screen it reads
"Search and filter". The pop-up does not open the phone's keyboard by itself. When
something is on, the button shows how many ("2") and one line under the tabs says
what, with **Clear**. A division alone reads `Showing: Competitive`. With a search
or My team, Upcoming and Completed list the whole season, so there the line reads
`Showing all nights: Competitive, My team, "rail"`. Clear removes the search and
both chips together. On Timeslots the line says `Showing: "rail"`, without "all
nights", because that tab stays on one night.

**The search box** ("Search teams"). On Upcoming and Completed it matches,
case-insensitively, against either team's name. The stored place is not searched
(since 2026-12-30): "Court 3" is the scheduler's own count, no card shows it, and a
match found by it looked like a mistake. On Timeslots (since 2026-12-24) it matches
the team's name, in the night on screen
only, together with the division and My team. Every time that has a match opens,
each time the text changes and on arrival with a search in the address. The
minute refetch does not open a time that the reader closed. These opens are not
written to the address. When the search is cleared, the first time group is open
again, as usual. A team with a double header stands at its first time, and its
badge still names the other one. There is no clear button in the box
itself and no result count. Searching to zero results gives its own empty state, "No matches", which repeats
what was typed (cut off after thirty characters) and has a **Clear search**
button. That message replaces the night's own empty message, which would blame the
league for what the search did. If a division or My team chip is also on, the chip message takes precedence: the
page shows "No matches match these filters", described below, instead of "No
matches", because a chip is the likelier cause. On Timeslots a search with no hits
says `No team called "rail" on THU 11.19.`, or, when a chip is on too, "Nothing
matches your search and filters." Both have a **Clear** button that removes the
search and the chips. After any of these clear buttons the focus goes to the
list, not to the search box, so no phone keyboard opens. Spaces at
the start or end of what is typed are ignored, so `alpha ` finds what `alpha`
finds, and spaces alone are no search: the whole list shows, as with an empty
box. A space inside the text still counts.

**The division chips.** One chip per _display_ division, so a league running
"Competitive High" and "Competitive Low" shows one **Competitive** chip covering
both. Single-select, like the Division/All toggle on Standings. A match counts as
being in a division when **either** team is: a Competitive team's match against
an Intermediate one appears under both chips. Like the search box, the chips
apply to **all three tabs**, including Timeslots, and a time whose every row is
filtered out is dropped rather than shown empty.

**My team.** Shown only to a signed-in member whose membership has been approved
— for anyone else there is nothing to filter to, so there is no chip to explain.
It narrows every tab to matches that member's team is playing in, on either side.
It is a separate control from the division chips because it is a different
question: a member can want their own matches in any division, or every match in
one.

Filtering to nothing gives its own empty state — "No matches match these
filters" with a **Clear filters** button — rather than the night's own message,
which would be a claim about the league that the chips caused. When the night has
no match on that tab in any division, the night's own message shows, because then
the chip is not the cause.

**The tabs.** Switching tabs writes the choice to session storage at once.

Groups remember being opened until the reader goes to another night or changes
tabs. After a change of tab, the group opened last opens again, because it is in
the address.

### Your night

The section shows only to a signed-in member whose membership is approved. It
sits between the band and the tabs, with the team's name on the right.

- It lists every match of the team on the night on screen, by start time, two
  beside each other on a wide screen. It ignores the search and the chips.
- Each row shows the time, the opponent, the record against that opponent when it
  has loaded, and the result or **Score**. A called-off match reads "Canceled" or
  "Postponed" and never offers Score. The rows are the ones Home uses, but here
  the time and the opponent are not a link: the reader is already on the page. At
  most one action is orange, by the rule in
  [Which action stands out](../home/your-next-match.md#which-action-stands-out).
- The same match says and opens the same thing here and on Home. A final match
  with recorded games has "View games" in its result box here too, and one without
  games is plain text. Back returns to the same night. (Until 2026-12-28 the box
  here was always plain text.)
- While a match of the night is still to play, one line under the rows says
  "**Board:** the league tells you at Marion Court.", as on Home
  ([Who gives out the boards](../home/your-next-match.md#which-action-stands-out)).
- A match that still has no result 16 hours after its start is not a row and is
  never "Up next". It gets the same **Score owed** line as on Home, under the
  rows, with **Report final** and **Live scoring**
  ([Score owed](../home/your-next-match.md#arrive)). A sent report reads "Sent for
  review", a started match has **Resume live**, and a match with its games decided
  reads "Awaiting confirmation". Only a reader who may score the match sees the
  line. (Until 2026-12-29 this page called such a match "Up next" while Home said
  "Score owed".)
- After a change of date, a match is not called "Score owed" until the live scores
  of **that** match are checked. Its line reads "Checking score" and offers no
  report (2026-12-29). An open report form stays open, with its text, when the date
  or the list behind it changes
  ([A result arrives first](../scores/submit-a-score.md#a-result-arrives-first)).
- When the page cannot check whether a match without a result is being scored or is
  already over, the section says "Live scores couldn’t be checked. A match here may
  already have its score." with **Try again**, and no match is named "Up next" until
  the check works. It says nothing on a night still to come. (Until 2026-12-28 this
  page said nothing at all.)
- When only the recorded games of a final match cannot be read, there is no notice:
  the result is right, but its box is plain text, without "View games".
- With no match row yet, on today or a later night, one line shows instead:
  "Your slots: 6:30 PM, 7:00 PM. Opponent not posted yet.", "Bye this week.", or
  "No match this night." when other teams play and theirs does not.
- On a playoff night the line reads "Your slots: 6:30 PM. See the Playoffs page for
  your opponent." On the evening the playoffs are finalized, or when the page could
  not read which season runs, it names the times only. A team with no slot then
  gets no line: it may still be in the bracket. "Bye this week." stays.
- On a past night with no match for the team it says "No match this night.", or
  the section is not there when nobody has a match that night.
- When the timeslots could not be read, it says nothing about a night with no
  match row: "No match" or "Bye" would be a guess. Match rows still show.

### Submit

Not applicable. The page commits nothing. An admin's Edit and Delete open dialogs
that own their own commits.

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Changed while editing                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role (visitor, player, admin)           | A visitor and a player see the same list. A member with an approved team also sees Your night above it, and the My team chip. A player who may score one of the listed matches also sees "Live score this match" on that card. On the day of a match, everyone who may not score it — a visitor, or a player of another team — sees "Watch live" on that card instead. An admin sees "Live score this match" on every open match and never "Watch live", and additionally sees an Edit and a Delete button on every card. | Admin granted or revoked elsewhere does not reach this page until something re-fetches the profile. The buttons stay as they were.                                                                                                                                                                    |
| The record's state                                 | Each match's own state decides which card it gets and which tab it appears in. Completed matches are only in Completed, everything else only in Upcoming — including a match whose result was never recorded, which counts as Upcoming rather than falling out of both tabs.                                                                                                                                                                                                                                              | A match completed elsewhere moves to the other tab when the schedule is re-fetched: every minute on a league night (Thursday from 4 PM Eastern), and when the reader comes back to the browser tab. The tab on screen does not change for it.                                                         |
| The season's state (active, archived, playoffs on) | Only the active season's matches are ever listed. With no active season the page has no matches, and a notice says that the playoffs are on or that it is between seasons. Archived seasons are read at [`history/past-seasons.md`](../history/past-seasons.md).                                                                                                                                                                                                                                                          | A season activated elsewhere reaches the match list at its next re-fetch. The notice, the messages of a night with no matches, and the left arrow's stop at the start of the season do not follow by themselves: see **Season scoping** below.                                                        |
| Viewport                                           | The same page and the same one night on every screen. On a wide screen time groups lay their cards out in up to three columns, Your night has two columns, and the filter button has words.                                                                                                                                                                                                                                                                                                                               | Rotating a phone re-flows the cards. Nothing is lost.                                                                                                                                                                                                                                                 |
| Keys the form honours                              | Nothing is focused on arrival. Tab reaches Change date, the two arrows, Refresh, the Score buttons in Your night, the tabs, the filter button, and every group heading.                                                                                                                                                                                                                                                                                                                                                   | Left and Right arrows move between the three tabs. Escape closes the calendar or the filter pop-up, as does picking a day in the calendar. Enter or Space opens and closes a group. The focus stays on a night arrow after a press, also at the last night. There are no shortcuts and no type-ahead. |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                          | While editing or submitting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on this page.                                                    | Closes the calendar or the filter pop-up if one is open, or an admin's dialog. It does not clear the search box and does not abort a write already sent.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                               | Every expanded group is lost except the time group opened last on the selected night, which is in the address. The search text, the selected date and the chips are in the address, so they come back with the browser's Back button, but not when the reader returns by the Schedule link, which starts a new visit. When the reader comes back by Back, the tab they left stays; by a link, the tab is picked again for the night. Switching tab inside the page keeps the reader's choice, also on another night while that tab has something for it. An admin's write already sent still lands, and the toast may appear over the next page. |
| Browser back or forward                                     | Returns to the previous page. Nothing is recorded.                                             | Back and Forward bring the search text, the selected date and the chips back from the address, the page returns to where it was scrolled, and the time group opened last on the selected night opens again (both since 2026-12-19); other expanded groups are lost. The page cannot prevent leaving.                                                                                                                                                                                                                                                                                                                                             |
| Reload, or the tab closed                                   | Re-fetches everything from scratch.                                                            | **The search text, the selected date and the chips survive**, because they are in the address. So does the time group opened last on the selected night; other expanded groups are lost. The tab the reader left stays too, except on a page opened from a link that names a night and not changed since: there it is picked again for the night.                                                                                                                                                                                                                                                                                                |
| Network lost mid-request                                    | The matches do not load and the "Loading schedule" error card appears with a Try Again button. | Reading carries on with what is already on screen. The minute polls pause while the browser reports itself offline. An admin's write fails and reports through its own dialog.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| The request fails or times out                              | The error card appears. The failed read is retried once before that.                           | A refresh that fails after a good load keeps the matches on screen. The "Updated" line then reads "Could not refresh. Showing the last loaded data (2:41 PM)." with **Try again**. The two timeslots reads retry twice on their own, waiting longer each time. When a night's timeslots still do not load, the Timeslots tab, and an empty Upcoming or Completed of that night, show "We couldn't load the timeslots for this night." with Try again, never "Nothing scheduled".                                                                                                                                                                 |
| The session expires                                         | No effect. Every read on this page is public.                                                  | Reads keep working. An admin's Edit or Delete fails at the database, and the buttons stay on screen because the browser still believes it is signed in.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| The same record changed in another tab, or by another user  | Not applicable before arriving.                                                                | The match list re-fetches every minute on a league night (Thursday from 4 PM Eastern to midnight), when the reader comes back to the browser tab or to the page, after a write on this device, and on Refresh. At other times an open page can be up to an hour behind. The Timeslots tab updates within a minute.                                                                                                                                                                                                                                                                                                                               |
| Browser autofill or a password manager writes into the form | The search box asks the browser not to autofill.                                               | No effect. There is no form on this page to fill.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| The window loses focus                                      | Nothing.                                                                                       | The polls pause while the tab is hidden. On return the match list re-fetches at once, and so do timeslots older than a minute, so both can visibly change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

After any interrupt the user comes back to a schedule rebuilt from the address and
from what was loaded. Nothing warns the reader when a link back to the Schedule
starts a new visit.

## Interactions with other systems

**Permissions and roles.** Reading is open to everyone. The two per-card controls
that depend on who is asking — the live-scoring link and the admin buttons — are
described in [`a-match-card.md`](a-match-card.md) and
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** Total. The page asks for the active season and then for that
season's matches. No active season means an empty schedule, with a notice that says
why. The page does not check again by itself which season runs. When an admin starts
the playoffs or a new season, a page that stays open and in front shows the old state
until the reader reloads it, or leaves it and comes back. An answer less than ten
minutes old is used again when the reader comes back.

**Validation and error display.** Nothing here is validated. Two reads can show an
error: the matches, and the timeslots of the night (see
[Cancel and interrupt](#cancel-and-interrupt)). With no matches loaded yet, an error card shows the reason
and Try Again. A refresh that fails after a good load keeps the matches on
screen, and the "Updated" line, now on its own row in the band, reads "Could not refresh.
Showing the last loaded data (2:41 PM)." with **Try again** (changed
2026-12-19). Before, any failed refresh, such as one dropped poll on league
night, replaced the whole night with the error card.

**Unsaved changes.** None to protect. The expanded groups are lost on navigation
and nothing warns about it, except the time group opened last on the selected
night. The search text, the date, the chips and that time group stay in the
address.

**Optimistic updates and rollback.** None on this page.

**Realtime.** None for the match list. Comments and reactions inside a completed
match card do subscribe; see [`a-match-card.md`](a-match-card.md).

**Offline.** Whatever is already loaded stays readable. The list of posted nights,
when it was not read before, counts as not known, not as empty (since 2026-12-22).
Nothing new arrives, the polls stop, and an admin's write fails and is lost. See
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Toasts and notifications.** The page raises none of its own. Toasts seen here
come from an admin's dialogs or from a write started on another page.

**URL state.** The night, the search text, both chips and the time group opened
last are in the address:
`/schedule?date=2026-09-03&q=amigos&division=intermediate&team=mine&slot=8%3A00+PM`.
The date is
always written, even on a visit that did not name one, so the week on screen can
always be linked to, bookmarked or reloaded. A chip that is off is written as no
parameter at all, so an unfiltered week is a plain `?date=` link. Everything is
written in place rather than as new history entries, so typing in the search box
does not fill the Back button.

`team=mine` names no team, so a link shared by one member does not show _their_
team to whoever opens it — it shows the reader's own, or nothing if they have
none. A `division` naming no real division filters nothing and the chips show
**All**; it is left in the address rather than rewritten, because correcting it
would mean writing the address before the reader has done anything.

A night named in the address is treated as a chosen night: the page's own habit
of moving off an empty guess to the last night played (see **Arrive**) is left
alone, so a shared link always opens the night it names, even an empty one. An
address whose date is not a real day is ignored and the guess applies as usual.

A link may also name one match: `#match-<id>` at the end, as Home's "my match"
row writes it. The page opens the night that match is played on, also when the
address has no date or another date (since 2026-12-22). The time group that holds
it opens by itself, and the page scrolls the card into view once the matches are
in. It does not stay centred: cards above it grow as their
head-to-head lines load after the scroll, and with fake data at 390 pixels the
card settled about 200 pixels below the middle of the screen. The address is read only when the group is
first drawn, so the reader can close it again. Before the 2026-11-09 phone polish
only the first time group opened, so a match at a later start time had no card
to scroll to and the page stayed at the top.

**A link to one match opens the tab that holds it** (Doug, 2026-11-10). The
page checks the match id before the date rule, on its first tab pick only:

- A match with no score yet is under **Upcoming**. Last week's unscored match
  opens Upcoming with its card, not an empty Completed tab.
- A scored match is under **Completed**. Tonight's finished match opens
  Completed, although the date rule says Upcoming on a league night.
- No match id, or an id the page does not know, keeps the date rule.

The first night picked by hand drops the match id from the address. Before 2026-11-10 a link to last week's unscored match opened Completed
with no card.

**The time group the reader opened last** (`slot`, since 2026-12-19) belongs to
the selected night only, because the labels repeat every week. Opening a group
writes it; closing that group drops it; picking another night drops it too, so
the new night opens on its first group as before. Back opens it again beside the
first group, on every tab. A label the night does not have opens nothing extra. A group that
holds a match named by `#match-<id>` still opens as well. On the Timeslots tab a
refetch (the minute poll) or a chip keeps every group the reader has open while it
is still there; only when none of them is left does the first group open again.
A search on that tab opens groups by its own rule (see **The search box**).
Before, each refetch and each chip closed them all and opened the first.

The tab and the other expanded groups are still not in the address. The tab does not
need to be: it is chosen to suit the night and the linked match, and Back keeps
the one the reader left (session storage).

**On a phone.** On a 390-pixel phone a visitor's first match card starts about
304 pixels from the top, and a member's own first match about 223 pixels. Before
2026-12-22 the date strip, the search box and the chips came first. The tab row
sticks to the top of the screen as the list scrolls under it. On a 320-pixel phone
nothing scrolls sideways, also with the text at 200%; then the date may take two
lines.

**Accessibility.** The night is a second-level heading, and a screen reader hears
the full date ("Thursday, December 17"), also each time the night changes. The
lists sit under a second-level heading that only a screen reader finds, "League
matches". Every time group is a third-level heading around a real button that
reports whether it is expanded. In a list of every night each date is the
third-level heading and its time groups are one level below. Its link to the group it opens uses an id the component library
makes; before 2026-11-10 the page made that id from the date, with spaces, and
the link was not valid. Every control in the band, the tab row and the pop-up is
at least 44 pixels high.

**Side effects the user can notice.** The page publishes its first twenty upcoming
matches as structured data for search engines, including team names, date,
the venue (Marion Court Room), and whether a match is postponed or cancelled. Opening it records an
ordinary pageview.

## Edge cases

- **The page goes by night, not by week.** No week number or week heading
  appears anywhere on this page.
- **A match whose team details are missing is silently dropped** from the list. It
  is not shown as "TBD" and nothing says a match is hidden.
- **Time groups sort by parsing the label as a time.** A label the browser cannot
  parse sorts unpredictably rather than being rejected.
- **A date group with matches but no parsable times** falls into a group named "No
  Time".
- **"Tonight" is worked out when the page draws.** A tab left open past midnight
  keeps the old label until something on the page changes.
- **A called-off match has no home in the data today.** The page can show
  "Canceled" and "Postponed", but no match carries one yet.

  > **Technical note:** the matches table has no status column.

- **A completed match with no game wins recorded** shows "0 – 0" under a "Final"
  badge.

## Open questions and verification

- **Two reads poll.** The Timeslots tab asks every sixty seconds, and the match
  list every minute on a league night.
  [`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md)
  lists the first and not the second. The foundation is the document that needs
  correcting, not this one.
- Not confirmed by hand: whether the tab bar's sticky backdrop reads correctly
  over a long list on a phone.
- Assumption: Thursday is the league's night. It is written into the page as a
  fixed first guess with no setting behind it, though the page now corrects
  itself from the data when that guess lands on an empty night.

Verified against `717rec` commit `ea5c8f4`, and amended alongside the code for
UX audit item W8 (the division and My team chips) and for the phone polish of
the schedule page (the calendar picker closing after a pick, a search with no hits getting its own message, and spaces at the start or
end of a search being ignored). Those passages
were written from the change and its tests, not from a fresh pass over the
running app.
The linked match's time group opening by itself and the scroll that finds it came
in the Wave 2 phone polish (2026-11-09), and the linked match's tab in the Wave 5
phone polish (2026-11-10). Both were measured in headless Chromium with fake data
at 320, 390 and 1280 pixels and are pinned by tests.
The night band, Your night, the filter button and one night at a time came on
2026-12-22. They were measured in headless Chromium with fake data at 320, 390 and
1440 pixels, light and dark, not on a real phone, and are pinned by tests. The
position of the first match is pinned in a browser test
(`e2e/reliable-interactions.spec.ts`).
The playoffs and between-seasons notice, and the messages of nights outside the
season, came later on 2026-12-22. They were written from the change and its tests,
not from a pass over the running app.
