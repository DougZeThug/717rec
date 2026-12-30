# League insights

## Summary

`/insights` is a single page about the whole league. While a season runs it leads
with one checked story, then gives the numbers: how big the league is, how
strong each division is, how even the competition is, how the divisions do
against each other, and which teams lead in six categories. It is the only page
in the app that describes the league rather than a team, a match, or a season's
table.

**Between seasons there are no live numbers, so the page is a different one:
[the offseason edition](#the-offseason-edition), six short stories from the
league's finished seasons** (2026-12-23; it used to say "No data yet"). The rest
of this document is the page while a season runs.

It is entirely read-only and entirely derived. Besides
what `/stats` already fetches it reads the division-against-division records, and,
for [the lead story](#the-lead-story), the same stored results as the
[League Record Book](../history/past-seasons.md#the-league-record-book) and the
latest published recap. Those last two are shared with other pages. Everything else is arithmetic done in the
browser over the standings.

The page is reached from an "Insights" button (on a phone under the rows, in "More stats", under the message when there are no rows, or, between seasons, also a link beside the last final standings) on
[`standings-and-rankings.md`](standings-and-rankings.md), and, between seasons, from
the **Between seasons** block on [Home](../home/the-home-page.md#arrive).

## The simple case

A player presses "Insights" on the standings. A spinner reads "Crunching the
numbers...". A second later the page shows a heading, "League Insights", and
these blocks down the page:

1. **[The lead story](#the-lead-story)**, when there is one: a navy block with one
   sentence, two bars and one link to the matches.
2. **Division Strength**: a horizontal bar chart, one bar per division, showing
   each division's average power score on a 0–100 axis. Hovering a bar shows its
   average power score, average win rate, and team count.
3. **League Parity**: a 0–100 parity index with a word for it — Very High down to
   Very Low — a coloured bar, and three numbers: standard deviation of power
   score, the gap between the best and worst team, and how many teams sit within
   ten points of the average.
4. **Division Matchups**: the combined head-to-head record between each pair of
   _different_ divisions, three rows, each ending in the share of games the
   leading division won.
5. **Top Performers**: up to six cards — Top Power Score, Best Win Rate, Toughest
   Schedule, Longest Win Streak, Most Improved, Biggest Drop — each naming a team
   and linking to it.
6. **Four stat cards**: Teams, Decided Matches, Avg Power Score with the median
   underneath, and Avg Win Rate. They were the first thing on the page until
   2026-12-27.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : open /insights
    loading --> full : standings and weekly trends arrived
    loading --> failed : any of the three sources failed
    loading --> edition : between seasons, or no team has played yet
    failed --> loading : press Try again
    full --> full : the Division Matchups card fills in separately
```

### Arrive

Three things load for the numbers: the standings, this week's biggest risers, and
this week's biggest fallers. Two more load for the lead story, which is on top: a
story that came later would push the charts down. The page waits for the first try
of those two, never for a retry, and works without them. The whole page waits — there is one spinner for
everything, not a skeleton per card.

A fourth query, for Division Matchups, runs independently and fills that one card
in later. Its card shows three grey bars while it waits.

The page is built to restore its scroll position when the user comes back with the
browser's back button. After a top-bar link it landed at the top in the one test
that tried it, and no person has checked the page by hand. The test notes are in
[Open questions and verification](#open-questions-and-verification). How the
restore works is in [navigation](../foundations/navigation.md#arrive).

**Nothing is written by arriving.**

### Leave without changing anything

Nothing is recorded and nothing is kept.

### Begin editing

There is nothing to edit. The page has no controls at all beyond the link in the
lead story and the links inside the Top Performers cards. It is the most inert page in the app.

### While editing

Not applicable. Nothing on this page responds to anything except new data.

### Submit

Not applicable.

## The lead story

Added 2026-12-27, for the time a season or its playoffs run. Home says what
happened. This block says what is behind it: **two teams whose regular season says
one thing and whose playoffs say the other.** For example "7 wins each. Quarry
Owls won 3 of the 4 playoff matches." Under it, one bar for the regular season and
one for the playoffs, then "See the 14 matches", which opens the pair on
[Compare](../teams/compare-teams.md) with the list of those matches open (one tap
since 2026-12-28; before, the reader had to find the list on Compare). Nothing is
stored: a corrected score changes the story.

**A pair counts when** both teams have a result this season and are not Hidden, one
team leads the regular season and the other leads the playoffs, and they have at least 10 decided matches, with 3 or more in each part. All seasons count. A tie or a
bye does not.

**A tie is named (2026-12-29).** The headline counts decided matches and says so when the
series has a tie: "Quarry Owls won 7 of 10 decided matches. Harbor Hawks won 3 and tied 1
of the 4 regular-season matches." The bar of that part reads "Regular season · 1 tie", and
a screen reader hears it too. The link counts all 11. (Before, the headline said "won all 3
regular-season matches" about four of them.)

**Which pair leads**, in order: a pair that met in the newest finished week of this
season, a pair with a team that this season's latest published recap names in its
headline, the pair that met last, the closest series, the longest series, then the
names. Until 2026-12-28 the headline came first, so an old series of one team in the
news could hide the pair that had just met. The week is the league week of the newest
night before today: tonight counts from tomorrow. In the playoffs, once they have a
result (a bye is not one), it is every pair that met in this season's brackets.

> **Technical note:** the league stores no day for a playoff match, so the newest night
> of the playoffs is not known.

**The line above the headline says how old the story is** (2026-12-28). A pair from
that week: "Week 8 · Head to head, all seasons". In the playoffs: "These playoffs ·
Head to head, all seasons". Any other pair: "From the archive · Last met October 22,
2026", or "Last met Fall 2026 playoffs". With no known last meeting it says only "From
the archive". A pair whose match tonight is already final can lead too, when no pair
from the week before has a story: "Tonight · Head to head, all seasons". A tie counts as
a meeting, and it is in the number of matches on the link, but nobody won it.

**No pair, no block.** The page then starts with the charts. It says nothing about
comebacks, close games or single throws, because the league does not record them.

## The offseason edition

Added 2026-12-23.

**When it shows.**

| Where the league is                        | Page title      | Line in the navy block                                                                   | Orange bar                     |
| ------------------------------------------ | --------------- | ---------------------------------------------------------------------------------------- | ------------------------------ |
| Between seasons                            | The Offseason   | "Next season starts Thursday, January 7. Live numbers come back with the first results." | Join the League (`/join`)      |
| Playoffs are on, but no playoff result yet | League Insights | "Playoffs are on. Live numbers appear after the first results."                          | See the brackets (`/playoffs`) |
| A season runs, but no team has a result    | League Insights | "Live numbers appear after the first results."                                           | Join the League (`/join`)      |

The date and the tilted "Back Jan 7" stamp show only between seasons, and only
while the next start is known. A second bar, **All past seasons**, opens
`/history`. Between seasons the live reads do not start. When the season itself
could not be read, the page tries the live numbers first.

**What it reads.** The same cached read as the
[League Record Book](../history/past-seasons.md#the-league-record-book), so
opening one after the other costs nothing. Since 2026-12-29 one more round of reads gets
the matches of last season's champions. Nothing is stored.

**A finished season** is not active, its playoffs are closed, it has started,
and it has team rows. "Last season" is the newest one. One line at the foot says
what the page covers: "From 10 completed seasons: Spring 2025 to Fall 2026."

**Team names are links.** In Champions, Records and On the way up, a name opens
its team page. A team whose row is gone is plain text.

**The six stories, in order.** A story with nothing to tell is not drawn.

1. **The top title.** The Competitive champion of each season, up to the last
   ten that have exactly one. An orange line marks a title the leader did not
   win. The headline asks "Who can stop <team>?" only when one team leads alone,
   has at least half of the titles shown, and won the last one. Otherwise it is
   "The race for the top title". Fewer than two titles: no story, and the
   champions lead. It comes first since 2026-12-24, because Home already leads
   with the champions' headline.

   **A result under review** (2026-12-29). A season whose Competitive title is in doubt
   (see below) keeps its place in the strip: an empty dashed frame and "Under review".
   It counts for no team and in no total, nobody else is named as the winner, and the
   text says "One result is under review." When it is the last season, no team "won the
   last one", so the headline is "The race for the top title".

2. **Champions.** Last season's champions, the top division first: logo, name,
   division, season record, and "First title on record" or "8th title on
   record". "Kept the title" shows only when the same team won the same
   division the season before, and only for plain Competitive, Intermediate or
   Recreational. A Hidden or missing division gets no tag. With two or more
   champions every row is the same size and the headline counts them: "Three ways
   to win it." (2026-12-29). With one, it is "<team> did it again.", "<team>
   took the top title.", or "<season> champions" when that title is not the
   Competitive one. Home keeps its own headline.

   **How each title was won** (2026-12-29). One line per champion, by the same rules
   as the [season card](../teams/team-details.md#the-simple-case): "Two finals for
   title No. 8.", "Seeded seventh. Four sweeps, then a 2–1 final.", "Swept by
   Corn Kitties and Here for Fireball. Beat both for the title." (the two names since
   2026-12-30, because this line stands alone; with three or more it is "Swept by all three
   playoff opponents."), or "Beat <team> for title No. 2." It stands in place of
   "8th on record". With no such story in the results the row keeps its count: "First
   title on record", or "Kept the title · 8th on record". The lines need one more round of reads. While
   it runs, the line's place is held; if it fails, the row says what it said before.

   **A title in doubt** (2026-12-29). A final corrected after the season closed leaves the
   old champion in the season record. The stories then ask the results, by the same rule as
   the [season card](../teams/team-details.md#the-simple-case): when a champion's own matches
   deny the title, that team leaves the list, with its record, its count and its link. In
   its place the list says "Competitive result under review". Fewer champions are counted in
   "Two ways to win it.", "8th title on record" and "Kept the title". It works for every
   finished season, not only the last one, and in both directions: when the results and the
   record agree again, the title is back by itself. A result that is only missing proves
   nothing, and the title stays. The stored record is never changed here.

   **A record in doubt** (2026-12-30). Any result corrected after the season closed also
   leaves old wins, losses and Power Scores. The stories count each team's results and
   compare them with its stored season record:

   | The results, against the record                                                    | What the stories use                                                        |
   | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
   | The same number of matches, the same wins and games                                | The record.                                                                 |
   | The same number of matches, other wins or games (a 2–1 that became 2–0)            | Wins and losses from the results. The Power Score is old.                   |
   | Fewer matches, and they fit the record                                             | The record: a gap proves nothing.                                           |
   | Fewer matches that do not fit, or more matches than the record                     | Nothing. The team's record is unknown until the season is worked out again. |
   | A newer read denies the team's title (that team, and who it met in those playoffs) | Nothing, for the same reason.                                               |

   Each match counts once. Hidden and withdrawn opponents count; a bye or a tie does not. A
   champion shows the checked record, or none when it is unknown. Stories 4, 5 and 6 say what
   they do. When the season agrees with its results again, everything is back by itself.

3. **Rivalries.** The three closest all-time records between two teams that both
   had a division (not Hidden) last season. Every decided match counts, playoffs
   too; a tie or a bye does not. A match that is in the season and in the archive at the
   same time counts once, as the season has it (2026-12-29). At least 10 decisions (matches with a
   winner). Order: smallest difference, then most decisions, then the newest season they met in, then name. The headline
   is "Dead even" at no difference, "Too close to call" at one, else "The closest
   rivalries". A ticket counts decisions: "10 decisions" (2026-12-30). A real tie stands beside
   them: "10 decisions · 1 tie". It is a tie only when the stored games are level and not 0–0.
   A match with no winner and no such games is a missing score, and the ticket does not
   mention it. The line under the tickets says "All-time, playoffs included. At least 10
   matches with a winner." Each ticket opens the two teams on
   [Compare](../teams/compare-teams.md).

   **A link to this story** (`/insights#rivalries`, from Compare; 2026-12-30) works as a link to the
   [Record Book](../history/past-seasons.md) does: when the edition has loaded, the
   heading "Rivalries" is near the top of the screen and has the focus. A reader who scrolled,
   tapped or pressed a key during the load stays where they are. A reload keeps the reader's
   place. With no rivalries, or when the read fails, the page stays at the top.

4. **Records: numbers to beat.** The longest run of wins in one season and the
   highest season Power Score (both by the Record Book's own rules), and the most
   match wins in one season, playoffs included. Every joint holder shows; a team
   that did it twice shows once with both seasons. "Open the Record Book" goes to
   the [Record Book](../history/past-seasons.md#leave-without-changing-anything), already open
   (2026-12-30).

   After a corrected result (2026-12-30) the wins are the checked ones. When a team whose
   record is unknown could hold or share a record, that record names nobody: the next team is
   not moved up. The same goes for a Power Score from a corrected season that could still be
   the highest, and for the longest run while a team whose record is unknown could hold it.
   A win corrected to a tie makes the record unknown. The story then ends
   with, for example, "Under review: Power Score. A result changed after its season closed."
   The other records stay.

5. **On the way up: biggest Power Score gains.** The three biggest gains between
   the last two seasons, for teams in the same division (not Hidden) in both, with
   8 or more matches in both. The gain is the difference of the two printed
   scores. Only last season's record is printed. When a team with a corrected result in
   either season could be one of the three, the story is not drawn (2026-12-30).
6. **Close matches.** The share of matches that went to a third game, one bar per
   season, newest first. A match is best of three, so the count is all game wins
   minus two for each match. A season with a tie, or with numbers that cannot be
   right, is left out. Each bar prints its share with one decimal ("29.9%", since
   2026-12-24), so close seasons read apart. The headline is the newest bar's
   share as a whole number: "30% went the distance". The sentence under it gives the count, then compares **shares**,
   not counts: "the highest share since <season>" (the newest earlier season with
   an equal or higher share) or "the highest share on record". It makes no such
   claim when the season before had an equal or higher share, when there is only
   one season, or when last season itself is left out. A season with a corrected result has
   old game counts, so it is left out too, and then no share is called the highest (2026-12-30).

**Loading and failing.** A spinner reads "Opening the league history...". A failed
first read, or no signal, shows "The league history did not load." with **Try
again**. A failed refresh keeps the page. A league with no finished season still
sees "No data yet".

**Accessibility.** One level-1 heading. Every logo has its team's name as text,
every bar has its share and count as text, and a rivalry ticket is one link that
reads its printed words in order: "Harbor Hawks 5–5 Quarry Owls 10 decisions
Compare". With large text on a phone the rows wrap; no value leaves the screen.

## What is counted, and what is not

The page divides teams into two populations and mixes them in one place.

**Active teams** are teams that have played at least one match **and** have a
power score. Everything on this page is computed over active teams: the averages,
the median, the division strength bars, the parity numbers, and every top
performer.

**All teams** is every team in the standings, including teams that have not
played. Only one number uses it: the **Teams** card.

**Near the average** on the parity card counts active teams only: "4 of 4 rated
teams", "Within 10 points of average". Teams with no rating stand on a line of their
own, "28 not rated yet", which is not there when every team is rated. (Until 2026-12-29
the figure was called "Competitive Teams" and read "4 / 32". "Competitive" is the name of
a division, so the end of the parity bar now reads "Even".)

**Decided Matches** counts the matches of this season with a winner, each one once, from the
same match list as the standings: the regular season and its playoffs. A tie, a bye and an
open match are not in it. A match against a team that dropped out counts too, and that team
is not named (2026-12-29; before, the card added the wins and losses of the teams in the list
and halved them, so such a match was half a match). When the match list holds fewer results
than the standings, the card shows "—" and "Some results missing". Until 2026-12-29 the card
was called "Matches Played".

## What each number means

| Number                | How it is worked out                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Teams**             | Every team in the standings, played or not.                                                                                                                                                                                                                                                                                                                                                                              |
| **Decided Matches**   | Matches of this season with a winner, each counted once. No ties, byes or open matches.                                                                                                                                                                                                                                                                                                                                  |
| **Avg Power Score**   | The mean power score of active teams, one decimal.                                                                                                                                                                                                                                                                                                                                                                       |
| **Median**            | The middle power score of active teams. Shown under the average so the two can be compared.                                                                                                                                                                                                                                                                                                                              |
| **Avg Win Rate**      | The mean win percentage of active teams, one decimal.                                                                                                                                                                                                                                                                                                                                                                    |
| **Division Strength** | Per division: average power score, team count, average win rate, average strength of schedule. Sorted strongest first. Divisions come from the team's division name, so a team with none is grouped as "Unassigned".                                                                                                                                                                                                     |
| **Parity Index**      | 100 minus four times the standard deviation of power score, floored at 0. A perfectly even league scores 100; a spread of 25 points scores 0.                                                                                                                                                                                                                                                                            |
| **Std Deviation**     | The spread of power scores, one decimal.                                                                                                                                                                                                                                                                                                                                                                                 |
| **Top-Bottom Gap**    | Best active team's power score minus the worst active team's.                                                                                                                                                                                                                                                                                                                                                            |
| **Near the average**  | Active teams within ten power-score points of the league average.                                                                                                                                                                                                                                                                                                                                                        |
| **Division Matchups** | Combined wins between each pair of different divisions, **across every season the league has ever played**. Matches played inside one division are not counted, and playoff matches never are — a bracket holds one division, so every playoff match is a same-division match. A team that dropped out and was moved to Hidden is counted under the division it played in; with no known division the match is left out. |
| **Top Performers**    | Six single-team superlatives, described below.                                                                                                                                                                                                                                                                                                                                                                           |

The six top performers, in order:

- **Top Power Score** — the first team in the standings, with its record.
- **Best Win Rate** — highest win percentage among active teams.
- **Toughest Schedule** — highest strength of schedule.
- **Longest Win Streak** — the longest current run of wins. Absent when nobody
  is on one.
- **Most Improved** — the biggest weekly power-score rise. Absent when nobody
  rose.
- **Biggest Drop** — the biggest weekly fall. Shown whenever there is one, even
  if it is a rise.

## Modifiers

| Modifier              | Set at arrival                                                                                                                                                                                                                                                                                     | Changed while editing                                                                                                         |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| The user's role       | No effect. A visitor, a player, and an admin see an identical page. Nothing here is gated and nothing is highlighted for the signed-in user's team.                                                                                                                                                | No effect.                                                                                                                    |
| The record's state    | With no team having played, [the offseason edition](#the-offseason-edition) takes the page ("No data yet" only when no season is finished). A card whose input is missing is absent rather than empty: no divisions means no Division Strength chart, no performers means no Top Performers block. | A first result being completed elsewhere turns the empty page into a full one on the next refetch.                            |
| The season's state    | Everything except Division Matchups is the active season, and nothing says so — there is no season badge on this page. Division Matchups is every season ever.                                                                                                                                     | A season activated elsewhere turns the page back to [the offseason edition](#the-offseason-edition) until matches are played. |
| Viewport              | The lead story is one column, and two on a wide screen. The stat cards are two across on a phone and four on a wide screen. The two charts sit side by side above a large screen and stack below it. Top Performers is one, two, or three columns.                                                 | No effect beyond re-flowing.                                                                                                  |
| Keys the page honours | Nothing is focused on arrival and there are no shortcuts. Tab reaches the lead story's link, then each Top Performer card; nothing else on the page is focusable.                                                                                                                                  | No shortcuts.                                                                                                                 |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                              | While editing or submitting                                                                                                                                                                                                                    |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on this page.                                                                                                                                                                                        | No effect. Nothing on this page can be in progress.                                                                                                                                                                                            |
| In-app navigation away, or switching tab within the page    | Nothing is lost. There is nothing to lose.                                                                                                                                                                                         | Nothing is lost.                                                                                                                                                                                                                               |
| Browser back or forward                                     | Returns to the standings, which is where nearly everybody arrives from.                                                                                                                                                            | Coming back is built to restore the scroll position; after a top-bar link it landed at the top in the one test that tried it (see [Open questions and verification](#open-questions-and-verification)). Nothing else about the page has state. |
| Reload, or the tab closed                                   | Reloads everything, spinner and all.                                                                                                                                                                                               | Same.                                                                                                                                                                                                                                          |
| Network lost mid-request                                    | The whole page is replaced by a card reading "We could not load league insights. Please try again", with a "Try again" button that refetches all three sources. **The underlying reason is discarded** in favour of that sentence. | A background refetch that fails leaves the numbers on screen unchanged, with nothing marking them stale.                                                                                                                                       |
| The request fails or times out                              | As above. Any one of the three sources failing replaces the whole page, even when the other two succeeded.                                                                                                                         | As above. The Division Matchups query failing is different: that card shows its grey bars forever, with no error and no retry.                                                                                                                 |
| The session expires                                         | No effect. The page is public.                                                                                                                                                                                                     | No effect.                                                                                                                                                                                                                                     |
| The same record changed in another tab, or by another user  | Not applicable before arriving.                                                                                                                                                                                                    | **No realtime.** A result completed by an admin does not reach this page until it refetches. Every number here is an aggregate, so one result changes almost all of them at once.                                                              |
| Browser autofill or a password manager writes into the form | No effect. There are no fields on this page.                                                                                                                                                                                       | No effect.                                                                                                                                                                                                                                     |
| The window loses focus                                      | No effect.                                                                                                                                                                                                                         | Returning to the tab refetches the standings, so the whole page can recompute while it is being read.                                                                                                                                          |

## Interactions with other systems

**Permissions and roles.** None. Everything is public and read-only. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** Everything except Division Matchups is the active season, and
the page never names it. Division Matchups is all-time and says so only in a line
of small print. See [`foundations/seasons.md`](../foundations/seasons.md).

**Validation and error display.** Nothing to validate. One failure replaces the
whole page with a generic sentence and a retry.

**Unsaved changes.** None.

**Optimistic updates and rollback.** None.

**Realtime.** None.

**Offline.** The page shows its generic failure card. Nothing is cached for
offline reading.

**Toasts and notifications.** None. This page produces no messages at all.

**URL state.** Only `#rivalries`, a link to that story of the offseason edition. There is nothing on the page to put in a
URL.

**On a phone.** The layout stacks and the Insights button that leads here is
under the standings rows, beside the "More stats" heading. The Division Strength chart keeps a fixed height of
240 pixels and its division labels keep 110 pixels of width, so long division
names are squeezed on a narrow screen. A Division Matchups row puts its record
under the two division names when they do not fit side by side. See
[`cross-cutting/on-a-phone.md`](../cross-cutting/on-a-phone.md).

**Accessibility.** The Top Performer cards are real buttons and work from the
keyboard. Team logos on them are marked decorative, which is right, because the
name is beside them. **Both charts are unreadable without sight**: the bar chart
and the parity bar carry no text alternative, and the numbers behind the bar
chart are available only in a hover tooltip.

**Side effects the user can notice.** None. The page shares its data with
`/stats`, so arriving here from the standings is usually instant and arriving
here directly is not.

## Edge cases

- **Decided Matches shows "—"** when a team in the standings has more results than
  the match list holds. It never shows a part of the total as the whole.
- **"Biggest Drop" can show a rise.** It takes the first of the week's fallers
  without checking that the change is negative, so in a week when nobody fell it
  shows the smallest riser as a drop. "Most Improved" does check.
- **Both weekly performers vanish together** when the weekly snapshots are
  missing, because both come from the same snapshot comparison.
- **A parity index of 0 does not mean no parity**; it means a standard deviation
  of 25 points or more, which is where the scale bottoms out.
- **Division Matchups counts every season ever**, so the numbers there are far
  larger than anything else on the page and cannot be reconciled with the Decided
  Matches card.
- **Division Matchups no longer has same-division rows.** They used to read
  "Competitive vs Competitive 112–112" — arithmetic, not a tie, because every
  match inside a division adds one win to each side. Three rows remain, one per
  pair of different divisions.
- **A division pair with no matches reads "0 – 0 no matches"** rather than being
  hidden.
- **Top Performers links to a team by its internal id**, while every other link
  to a team in the app uses its name.
- **Divisions in the strength chart are coloured by position**, not by identity,
  so a division's colour changes when the order changes.

## Open questions and verification

- **"Biggest Drop" can be a rise.** The risers list is filtered for a positive
  change and the fallers list is not. **May be worth treating as a bug rather
  than documenting.**
- **One failing source blanks the entire page**, including the cards whose data
  arrived successfully. **May be worth treating as a bug rather than
  documenting.**
- **Both charts have no non-visual equivalent.** The parity index and the
  division averages are read out nowhere but a hover tooltip and a coloured bar.
- **Division Matchups is all-time while the rest of the page is one season**, and
  the card's small print says only that it uses "each team's display division at
  the time of the match".
- Not confirmed by hand: whether the Division Matchups query is slow enough on
  the live database to leave its skeleton visible for long — it reads every match
  ever played, every archived match, every playoff match, and every team-season
  row.
- Not confirmed by hand: what the parity index actually reads for this league,
  and therefore whether the 0–100 scale is usefully spread.
- Assumption: during a season the page is meant to be found from the standings.
  The Help page's quick buttons link to it too.

Verified against `717rec` commit `ea5c8f4`.
The offseason edition was added on 2026-12-23. It was checked against the league's real public data in headless Chromium at 320, 390, 768 and 1280 pixels, light and dark, not by hand on a phone.
The Division Matchups wrap and the 12-pixel chart scale and parity labels came in
the Wave 4 phone polish (2026-11-10), measured in headless Chromium with fake
data at 320, 390 and 1280 pixels.
The scroll behaviour changed after that commit: a link now opens the new page at the top ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured in a real browser against fake data on 2026-11-05; see [navigation](../foundations/navigation.md#open-questions-and-verification).
The restore of the scroll position on Back changed again on this branch (not yet live), as part of the same follow-up ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured by script only, on 2026-11-06 (fake data, headless Chromium, dev server), and no person has run it by hand. The page came back at the saved offset in 1 of 1 run after a footer link and in 3 of 3 runs after the Schedule tab of the phone's bottom tab bar. The code before the change also gave 3 of 3 for the Schedule tab, so the 2026-11-05 top-bar result (a top-bar link, then Back, landed at the top) did not repeat, and this test does not show the change on this page; what differed is not known, because the real top bar was not tried. Back from a team page was not tried, because the fake data has no link to one on this page. Safari, iOS and real phones were not tested.
