# A team's page

## Summary

`/teams/:teamId` is everything the app knows about one team, on one long page:
who is on it, how it has done this season, who it plays well and badly against,
every match it has played, and what it has won across every season it has
existed.

Almost all of it is folded away. The page opens with the team's identity, two
summary cards, the roster and the match history; the other sections are closed.
Stats & Report Card, Matchups & Rivalries and Career & Achievements fetch their
numbers only when opened. Player Stats is different: it asks for its numbers as
the page loads, and it does not appear at all when live scoring has no rounds for
the team. A user who never opens anything sees a short page and the app never
asks the league for most of the data.

The address in the URL is normally the **team's name**, not its id. That has
consequences a user can notice, and they are set out below.

## The simple case

A user taps a team anywhere in the app. The page shows a skeleton for a moment,
then the team's logo, its name in large letters, its division as a badge, a line
reading "Last match: W 2–1 vs Off Dogs" (the game wins), and a row of small round **badges** for
what the team has won.

Under that, two cards side by side: **Power Score**, with a gauge and the team's
record; and **Ranking**, showing the team's place out of the whole field with an
arrow for which way it has moved.

Under the cards is one line, **Compare with another team →** (2026-12-23). It opens
`/compare` with this team already chosen on the left. A Hidden team's page leaves it
out, because Compare lists no Hidden team.

The **Next match** sits above the two cards when the team has one (on a wide
screen it is beside the name). When live scoring has already decided a match, it is
no longer the Next match. The page shows the match after it. If the live check
fails, the page still shows the next open match, but headed "Next match · not confirmed",
with "Live scores couldn’t be checked. This match may already be over." and a **Try
again** button (2026-12-27; before, it gave no warning). A match on a later night gets
no such line, because it cannot be over.

Then **ROSTER**, listing every player as a chip. It is always in view and has no
open or close button (since 2026-12-23). Then, in this order:
Player Stats (closed, and only when the league has been scoring matches live),
Stats & Report Card (closed), Matchups & Rivalries (closed), **Match History**
(already open — it is what most people came for) and Career & Achievements (closed).
A team with no match played this season (off-season, or before its first match)
gets the other way round: Match History closed and Career & Achievements open,
unless the address names a section.

**A team with no result this season (2026-12-19).** When the team has no match
won or lost this season and no Power Score yet (the off-season, or before its
first match), the two summary cards would only say 0-0 and "—". The page now
puts **last season** there instead, under a label that names it: "Last season ·
Fall 2026", plus the stored finish when there is one ("· Champion", "· Runner-up",
"· Third place", "· 5th in the playoffs"). The two cards show that season's
**record** (with its division) and its **stored Power Score**. There is no
standings place: the app does not store a past season's standings rank, so it
does not invent one. This is the one place where the page marks a number as not
from the active season. A team with no past season says "First season — no
results yet", but only after the past seasons were read. If they cannot be read,
the page says "Last season could not load" with a **Try again** button that
reads them again, never the plain cards' 0-0. While the read has not answered
yet (for example, the phone is offline), the page keeps the plain cards.
Last season is the newest season with a match won or lost, a stored Power
Score, or a game played. A season of only ties has no stored Power Score, so it
is found by its game counts and reads "Ties only — no wins or losses" instead
of the two cards (a tie stored with no game counts is still skipped). The Teams
page picks the same season for its cards: both sort by start date, newest
first, unknown dates last, and the season id breaks a tie between two seasons
that start the same day (2026-12-21).
The Stats & Report Card header drops its "0-0" in this state. Inside it, the
season breakdown (which could only show zeros) is left out, and the report card
starts on **Career**, because there are no season grades yet (2026-12-23). Career &
Achievements still opens on arrival. A team with only ties has a Power Score, so
it keeps the current cards.

**The story of last season (2026-12-30).** Between the label and the two cards stands one
headline: the first story of the team's season card, for example "Seeded seventh. Finished
first." On the card the results stand under the headline and explain it. Here they do not, so
a headline that needs them says more: "Oct 29. Two matches, two wins.", "Corn Kitties and
Here for Fireball swept us. We beat both for the title.", "4–0 in regular-season matches that
went to Game 3." The copied text uses the same words. The card and its picture keep the short
headline (2026-12-30). Every team has it, by the league's decision. The headline and "See the season card"
under it are one link, which opens that card at that story. Back returns to the team page,
with the focus on the link. A season with only a plain record has no story, and the cards
say the record already: then the link stands alone. Its place is held while the season is
read. When the read fails, with no signal, when there is no card, or when the card is about another season
than the cards, nothing stands there. A season of only ties has no headline.

The headline is there only while last season is: with the first result of the new season,
this season's cards take the place of all of it. A title that the bracket denies (a final
corrected after the season closed) is not in the headline, and the label and the career
sections then read "Place under review".

**A record that a result denies (2026-12-30).** The season's stored wins, losses and Power
Score are as old as the last night. When a result was corrected after that, the page checks
the stored season against the team's own results, with the same rule as
[History](../history/past-seasons.md) and [Insights](../stats/insights.md):

- **The results hold as many wins and losses as the record counts:** the record is counted
  again from them. A title that the correction does not touch stays.
- **They hold fewer, and nothing in them denies the record:** the stored record
  stays. An old season is not put under review only because its results are not all stored.
- **Anything else:** the record is not known, and "Under review" stands in its place. So
  does the record of a win that was corrected to a tie, and a season of only ties when a
  tie was corrected to a win.

A denied record has an old Power Score too. It cannot be worked out again here, so it reads
"Under review", with a line under the two cards: "A result changed after the season closed.
The record is counted again from the results." The season table follows the same rule: it
leaves that score out of the average and the trend, and names no **Best Season** while the
score in review could be the best one. The season card says the new record in its
text, its three records, its picture and the copied words, and in the headline when the
headline is the plain record. An address that was copied
before the correction opens with the new record. A picture that was saved before cannot
change, and the card says so. The [Teams page](browse-teams.md) shows the same figures.
Nothing stored is changed. While the results load, or when they cannot be read, the stored
figures show.

The Career Power Score chart draws no point for that season and names it under the chart. An
average with no score left to count reads "Under review", not 0.0.

**Career figures after a corrected result (2026-12-30).** Career & Achievements,
[Compare](compare-teams.md), the career table and the all-teams chart on
[Standings](../stats/standings-and-rankings.md), its CSV, the report card and the
[Record Book](../history/past-seasons.md) use one rule, so they say the same. Each season is
checked as above, and the answers are added up:

- **The results hold the full season:** its wins, losses and games are counted again from
  them. Other seasons keep their stored figures.
- **The results deny the season but do not give the right figure:** the career figure is
  "Under review". It is never a zero, and it is not worked out from a part of the results.
- **Career Power Score:** the season's old score cannot be worked out again here, so the
  career score is "Under review" too.
- **A title or second place that a corrected final denies** is not counted. Its seal goes
  too, at the top of the page and in Career & Achievements. When a team has titles that are
  sure, the number says what it can be: "7 or 8". With none it reads "Under review". The
  line under the header seals says the same: "7 or 8 titles", or no line. A count of second
  places that is sure stays next to it, here and in the career table.
- **A team whose results are not all stored** proves nothing alone. But when a team that it
  met lost or gained a win, and no other team shows the other half of that change, its
  record can be off by that match. Then its record is "Under review" too.
- **Strength of schedule** does not change: it is about the opponents, not the results.

A figure under review leads nothing: no rank pill, no place, no accent colour on Compare and
no grade. Another team keeps its rank and its grade only when the figure in doubt cannot be on
either side of it, and the team in doubt still counts, so nobody moves up. The team page and
Compare read one team's results first. When the league's career read is there, its answer
goes first, because it sees the other teams too. A line over the career figures names the seasons: "A result changed after
the season closed: Fall 2026. These career figures count the new result. The ones that it
leaves open are under review." Nothing stored is changed.

**Limit:** the title seals beside a team's name in the Standings rows and in Top Teams on
Home still show the stored title until the season record is corrected. So does the header of
the team page while a season runs.

**The season card (2026-12-28).** The headline above opens it, and so does an address with
`?card=last`: the team page with the card at the top. It covers one **finished** season (the season and its
playoffs are both closed): the season, the division, the playoff finish, the regular
season, playoff and full records, and one headline with the results that prove it.

**The card is the top of that page (changed 2026-12-28).** The team's art and name stand
on it once, and the record stands on it once. The story and its results come first. The
list of choices and the buttons follow under the card on a phone, and stand beside it on
a wide screen. Under them come the next match, this season's figures when the team has
played this season, and the rest of the team page. Last season's figures are not shown a
second time. While the card loads, its place is held empty. When there is no card (the
season is still open, no season is finished, or the read failed) the normal top of the
page shows, with the reason under the name.

A headline of two sentences breaks between them when it does not fit on one line, on the
page and in the picture (2026-12-29).

The team picks what the card says, from a list. One of them is on when the page opens
(see "The first story" below):

| Choice                         | Offered when                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The answer                     | Every playoff opponent (two or more) had won every regular-season match with the team 2–0, each on a stored date, and the team won all its playoff matches and the title. "In our words" comes first: "They both swept us. We beat both for the title."                                                                                                                                                                                                                                   |
| The run from a low seed        | The team came from the lower half of the seeds and won the title without a playoff loss. Every team of that bracket must have its seed stored. "Seeded seventh. Finished first." Each playoff opponent shows with its seed, beside the round: "Grand Final vs No. 4" (2026-12-30). The line under it is short: "Four sweeps, then a 2–1 final."                                                                                                                                           |
| The title                      | The team won its division. The count holds the titles up to that season, never later ones. A title won through a bracket reset says so (see below).                                                                                                                                                                                                                                                                                                                                       |
| Game 3 record                  | Three or more regular-season matches went to Game 3 and the team won all of them.                                                                                                                                                                                                                                                                                                                                                                                                         |
| First win                      | The season began with three or more losses and then a win. "In our words" is added only when the beaten team has a confirmed title that season, and it comes first then (2026-12-29).                                                                                                                                                                                                                                                                                                     |
| Win over the champions         | The team beat a team that has a confirmed title that season.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| The night of …                 | The team won every match of a night with two or more matches.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| The run to the final           | A runner-up whose every playoff match is known, in one bracket, ending in a lost final. The headline says the most that is proven: "0–4 to start. Then Game 3 of the final." after three or more losses at the start; "One game from the title." or "One game from forcing a reset." only after a Game 3; "Three sweeps to the final." when only the finals were lost; else "All the way to the final." The line under it tells the way there (see "The way of a runner-up", 2026-12-30). |
| The way to third place         | The team lost more than it won in the regular season and then finished third. The stored place is not enough: the last playoff match must be the losers' final. "0–12 going in. Third place coming out." (2026-12-29)                                                                                                                                                                                                                                                                     |
| The turnaround                 | Four or more losses at the start, and a full record that is even or better. "0–4 to start. 8–8 at the end." (2026-12-29) The line under it counts from the first win: "The first win came in match five. From there Pepperoni Cheesers went 8–4, playoffs included." The marks carry "First win: match 5 of 12, regular season" (2026-12-30).                                                                                                                                             |
| The winning run                | Five or more regular-season wins in a row. Every match must have a stored time of its own (2026-12-29).                                                                                                                                                                                                                                                                                                                                                                                   |
| The close losses               | A losing season with five or more losses in Game 3, half of all losses or more. "One game short, six times." (2026-12-29)                                                                                                                                                                                                                                                                                                                                                                 |
| Every match with the champions | The team met a champion of this season in an earlier season too, and won every time. All earlier seasons must be fully stored, and every match must be of a season the team has a record for. The text says up to which season it counts (2026-12-29).                                                                                                                                                                                                                                    |
| The league on week …           | A published recap has an approved line about the team. The card links to that recap.                                                                                                                                                                                                                                                                                                                                                                                                      |
| A first matchup and more       | Only when the season has no title, final, Game 3 record or win from this table: a first matchup, a repeat opponent, the first night. These come after the plain record and hold no praise.                                                                                                                                                                                                                                                                                                |
| Plain record                   | Always.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

**The first story (2026-12-29).** The list and the first story are two questions. The list
has one fixed order. The first story is the strongest kind that the results prove, in this
order: a title; the way to the final; a season that turned (third place, or a turnaround);
three or more matches of one night, all won; something that held all season (Game 3 record,
winning run, close losses); a first win after three or more losses; a win over the champion
of the same division or a higher one; a win over the champion of a lower division; the
usual two matches of a night, both won; the plain record. The same results always give the
same story. No rule knows a team by name, and nothing is random. An address that names a
story keeps that story when another one leads later. Before this, 13 of the 27 cards of
Fall 2026 opened with a win over a champion, and no runner-up opened with its final. Now
two open with one such win, and two with every match against a champion.

**What the bracket proves (2026-12-28).** A playoff result carries the round as the bracket
page names it, for example "Winners Final". It has no round when two of the team's stored
matches share one. A final gets a label in three stories only:

- **A title through a bracket reset.** The first final reads "Won 2–0 to force a reset" and
  the second "Won 2–0 for the title". The bracket itself must prove it: it holds exactly two
  rounds of finals, the team won both against one opponent, and it lost once before that,
  on the winners' side. Two finals with the same score prove nothing alone.
- **The answer.** "For the title" stands on the one final the team played. It needs no
  second final and no loss: the team won every playoff match (see the table above).
- **The run from a low seed.** "For the title" stands on its last final, in orange.

Any other title is the simple one, with no label on its final.

**The matches behind a pattern (2026-12-30).** A winning run, close losses and a turnaround
are drawn as a row of marks, W and L. A button under the marks opens the matches they stand
for: "See the five wins", "See the six close losses", "See the 0–4 start and the 8–4 after
it". The list is closed at first. Each line has the day (in the playoffs, the round), the
opponent and the score, and links to that match. A turnaround has the parts of its sum: the
start, the rest of the regular season and the playoffs, each with its record. A hidden team
is "Another team" here too, with no logo and no link. The list stays open after Back and
after a reload. Another story starts closed. The picture does not show the list.

**The way of a runner-up (2026-12-30).** The line under the headline is the strongest of
these that the bracket proves: the team lost to an opponent and beat it later on the way to
the final ("Toss D.Bag swept Wrong Hole in the winners’ bracket. Wrong Hole swept them in
the rematch to reach the final."); it beat one opponent twice ("Here for Fireball swept
Burning Holes & Taking Souls twice on the way to the final."); it won two or more matches in
a row after its only loss. A team that came through the losers’ bracket had to win two
finals, so the line ends with "A win there would only have forced a second final." When the
matches do not prove the way, it says only that the team reached the final. (Before, it said
"They still needed another win for the title.")

**Two sides of a result (2026-12-29).** The left side is the opponent: the round, the seed
when the story is about seeds, and the name. The seed stands beside the round, over the
name, so a short name keeps one line (2026-12-30). The right side is the
team of the card: "Won 2–1", and under it what the win was worth. Before, "No. 4 seed. Won
the title" stood under the opponent's name, as if the opponent had won. A screen reader
hears the team first: "Sweat Bandits beat No. 4 seed Wrong Hole 2–1 for the title."

**Where the links go (2026-12-29).** Each match with its score is a link: it opens
[Compare](compare-teams.md) with the two teams, their match list open and that one match
marked. Back returns to the same card, on the same line. A match against a hidden team, or
one that the card cannot name, has no link. **Every match with <team>** opens
[Compare](compare-teams.md) with the whole match log open. **See the bracket** opens that
exact bracket with this team's own matches in order above the full drawing (see
[Reading a bracket](../playoffs/read-a-bracket.md#one-teams-path)).

**One match, two stories (2026-12-30).** A team's first win can be the loss that the other
team answered with a title. Then each card has one flat, dark block as wide as the card. It
stands after the results and the record, above the small links. The whole block is one link
to the other story. It holds three lines: the date of the match and "The other side", then
"How Hole Enchilada Dogs answered" with "Read the champions’ story" on the first win, or
"The first win of Corn Kitties" with "Read their story" on the answer. With no stored date
the first line has none. Two answers are two rows of the same block. (Before, it was one
small link between two others, with the same type, and it read like a footnote.)

It shows only when both cards are of the same finished season, both tell that same
match with the same score, and both teams are listed. Two other cards are read at the most,
and only for these two stories. While they load, when a read fails, or when the other card
is in doubt, there is no link and no message. Back returns to the link. The picture and the
copied text do not change.

When the last final and the stored place disagree, the
bracket is right: a stored champion that lost it reads "Runner-up" on the card, and a team
that won it with another stored place gets no place there. Two old brackets store both
finals in one round: the position in the round then says which one was the last.

**A finish in doubt (2026-12-29).** The stored wins and losses can be as old as the stored
place: a final corrected after the season closed changes the match, not the season record.
Then the matches do not add up to the record, and the last final denies the stored place.
The card names no finish and tells no title, on the page, in the picture and in the copied
text. Its only choice is the plain record, counted again from the results (2026-12-30; before,
it repeated the old one), with one line: "The season record and the playoff
results do not agree yet, so this card names no finish." It names no opponent. When the
season record is corrected too, the full card comes back. A match that is missing or stored
twice proves nothing alone: the stored place then stays, unless the team lost two matches in
one double elimination bracket. In a single elimination bracket the last final is not
marked, so the card cannot see a wrong title there. (Before, the card still said "Champion"
over a lost final.)

The rest of that page holds the same place back (2026-12-29). The career totals, the
playoff history, the chart, the seals and the season table show "Place under review" or no
place for that season, and the Championships number does not count it. Older titles stay.
Another team's card does not call that team a champion either: it reads the last final of
each double elimination bracket of the season. [History](../history/past-seasons.md), Home
and [Insights](../stats/insights.md) use the same rule. Since 2026-12-30 so do the team page without
`?card=` and the career rankings, for every closed season. An older title in doubt is not counted
in "title No. 8" either: the card then says "the title".

Each choice comes from the stored results, so a corrected score changes it or removes it.
A team that dropped out that season is never named, and its match still counts. A match
with no stored score is never told. While one regular-season match has no stored date, the
card offers no "first night" and no perfect night, because that match can belong to either
(2026-12-29). When a match is missing, the card shows the stored record only, with no
pattern. When the results deny the record and do not give the right one, it shows "Record
under review" and says why (2026-12-30). Two matches stored at
one time, or one match with no date, leave the order open, so none is "the first win". A
match with no date can still be told; the text then says "in the regular season", not a day. A
title is confirmed only when no other place is stored beside it. When two brackets of one
division each had a champion that season, the words are "a division champion". "First time
against" is offered only when every earlier season's matches are fully stored. Names are the ones in
that season's newest published recap when there is one ("Now called …" follows after a
rename); without a recap they are today's names.

**Save picture** makes a 1080 × 1350 picture. **Share** opens the phone's own share
sheet with the picture, the words and the link; it is there only when the browser can
share. **Copy text and link** works without a picture. Nothing is posted for the team.
The page, the words for a screen reader and the picture hold the same facts. **The picture
has room for five lines** (2026-12-30). A longer run keeps, in this order, its last match, a
match with a label ("for the title"), a loss and its rematch, and then the first matches.
The lines stay in the order they were played. The others share one line in their own place,
with their results: "2 more wins: Smooth Sliders 2–1 and Happy Valley Hole Hunters 2–0".
The page always has every match. **The copied
text is short** (2026-12-29): the team and the season, the headline with at most one fact,
and the link. The scores are on the card that the link opens. For example, "Sweat Bandits ·
Fall 2026" on the first line and "Seeded seventh. Finished first. Four sweeps, then a 2–1
final." on the second, then the link. After **Save picture** the page says that the download
started, because a browser
does not tell a page that a file was kept.

**The link (changed 2026-12-28).** When the user picks a choice, the address takes the
season, the choice and, for a choice about one match, opponent or night, a short code for
it (`event`). It replaces the address, so Back still leads to the page before. Other parts
of the address, the scroll position and the focus stay. A reload, a new tab and the copied
link show the same card, also after a rename and for a reader who is not signed in.

If the choice is no longer true, the page names the moment, says what changed and shows the
plain record. This is also so when **another** match took its place: a link to a first win
that was corrected to a loss never shows the new first win as if it were the old one, and
a link to "The answer" does not follow to a title won against other teams. A
link from before this change has no `event` and follows the choice. A picture that is
already saved cannot change, so it carries the date of its results. No player is ever on
the card.

Once the user scrolls past the header, a bar drops in at the top of the window
with five buttons: Overview, Stats, Matchups, Matches, Career. Tapping one
scrolls to that section.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> resolving : arrive at /teams/<name or id>
    resolving --> loading : the name is matched to a team
    resolving --> not_found : no team has that name
    loading --> shown : the team and its matches arrive
    loading --> not_found : there is no such team
    shown --> section_open : open a folded section (it fetches its own numbers)
    section_open --> shown : close it
    shown --> shown : scroll past the header, the section bar appears
    not_found --> [*] : press Back to Teams
```

### Arrive

The address holds either the team's id or its name reduced to lower case with
the punctuation removed — `Baggin' & Braggin'` becomes `baggin-braggin`. **Every
link inside the app uses the name form.** An id only appears if it was typed or
came from an old bookmark.

A name has to be matched to a team first, which means fetching the whole team
list, **hidden teams included**. So a hidden team's page opens normally from a
direct link even though the team is absent from every list. The page does not print
the word "Hidden" under the name, because it is a word for admins (2026-12-27). A season
in which the team dropped out names the division it really played in, or "Unknown".

The whole page waits: until the team, its matches, and the name match have all
resolved, there is nothing but a stack of grey blocks. There is no partial page.

What is shown once it resolves, in order:

| Section               | State                                                            | What it holds                                                                                 |
| --------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Header                | always drawn                                                     | logo, name (wraps; a long word with no space breaks), division badge, last match line, badges |
| Overview              | always drawn                                                     | Power Score with the season record; Ranking out of the field, with the change since last week |
| Roster                | always drawn (no toggle)                                         | one chip per player, or "No players registered"                                               |
| Player Stats          | **absent** unless live scoring has recorded rounds for this team | per-player points and bags per round                                                          |
| Stats & Report Card   | closed                                                           | the season's full breakdown, advanced stats by season, and a report card                      |
| Matchups & Rivalries  | closed                                                           | closest rival, best matchup, worst matchup, and the record against every opponent             |
| Match History         | **open** (closed when no match this season)                      | every completed match this season                                                             |
| Career & Achievements | closed (open when no match this season)                          | career totals, a power score chart across seasons, and every badge                            |

The contents of Stats, Matchups and Career are **not loaded until they are opened**, so the
first opening of any of them costs a wait, and closing and
reopening within five minutes is instant. A section named in the address counts
as opened, and pays that cost on arrival.

The closed section headers show a summary where they have one: Stats & Report
Card carries the team's record beside its chevron.

**Playoff History** in Career & Achievements lists **every** playoff finish the
team has, **newest season first** (by the season's start date, so Summer 2 2026
comes before Summer 1 2026), one ruled row each. Every row has the same two
lines at every width: the season and the finish ("Champion", "Runner-up" (each
with its small seal) or a place such as "3rd place"), then the division with the
playoff record ("Competitive · 3-2", byes left out) and the bracket link. Long names wrap; nothing is cut off. Two finishes in seasons that start on the same day show the better
rank first. The finish word reads the stored title and runner-up flags first,
so the list says "Champion" exactly as often as the Championships number above
it. On 2026-12-26 every stored title and runner-up flag agrees with its stored
place. A row links to its **bracket** on the
Playoffs page (`/playoffs?season=<id>&bracket=<id>`) when the team played in
exactly one bracket that season and it can be drawn; a legacy bracket (the 2025
seasons) gets no link. A team with no finish reads "No playoff finishes yet."
The bracket lookup is one read of the team's playoff matches, made only when
the section is open. Before 2026-12-19 this was "Recent Playoff Finishes": the 8
newest as tags such as `#1 · Fall 2026 (Competitive)`, with no links. Only the
display changed: the Career Power Score reads the same finishes as before.

**A missing place is not a missing team.** When a closed season has no stored
place for a team that played in its playoffs, Playoff History says "Place under
review" beside the record. The season table (in Stats) shows "3-2" and
"Place under review", which links to the bracket. A dash means that the team was
not in the playoffs. While the playoffs still run, only the record shows. A place
that two teams of a division share reads **T5** in the season table and in Playoff
Journeys. "Place under review" never counts in the Career Power Score.

**The season table on a phone (2026-12-26).** Below 1,024 pixels the table has no
Playoff column. The same facts are in one line under the season name, for example
"Playoffs · T5 · 3-2", or "Playoffs · 3-2" with the "Place under review" link under
it. A team that was not in the playoffs has no line. A season with a stored place
but no stored playoff matches shows only the place.

The season name in that table is a **button** when the season has division records
to show. It opens and closes them by tap, Enter or Space, and a screen reader hears
whether they are open. Its tap area is 44 pixels high. A click anywhere else on the
row does the same. A season with no division records has plain text there.

One card over the table reads **Long-term Power** (before 2026-12-26: "Trend").
It says Improving, Declining or Stable, and under it which seasons it compares, for
example "Last 4 vs previous 5 seasons". Only seasons with a Power Score count. The
newest half is compared with the rest, so with an odd number the older side has one
more. A difference of 3 points or less is Stable. With fewer than two such seasons
it says "Needs 2 seasons". It is not the weekly movement on the Ranking card.

The **Insights** tab lists the playoff finishes once, in Playoff Journeys, by the
stored place: first place reads "Champion" and second "Runner-up". The separate
"Championship History" block was removed on 2026-12-26.

Pressing a **placing seal** (champion, runner-up, third place) opens its dialog
as before; the dialog now ends with a button that names the season, for
example **View Fall 2026 bracket**, to the same bracket, under the same rule (no button for a legacy bracket, or while the
lookup loads). The seals are ordered championships first, then newest season
first (see [badges](../stats/badges.md)). A
badge seal's spoken name adds its season when the badge has one (the name of
its season, else the name saved on the badge), for example "Competitive
Champion, Fall 2026". A large seal (Career & Achievements)
is named with the words printed on it instead, for example "Champion, Comp,
Fall 2026", so a voice-control user can say what they see. On a wide screen
the header seals have a 44-pixel hit area too, and they do not grow on hover.

Under the header seals one line counts the titles, such as **8 titles**, when a team has
two or more championship seals (2026-12-26). The seals stay.

At the top of Career & Achievements, **Career Record, Championships and Career
Power Score print large** in poster type, in their own row. The other career
numbers print smaller below them. The career tiles carry no decorative icons,
and the division names in Records by Division have no coloured icons (changed
2026-12-18). Colours that carry meaning stay: the Power Score tier, sweep rate,
SOS, percentile pills and division win %.

Under the Career Power Score a line writes the rank out: **"5th of 27 current
teams"** (2026-12-26). "Current" means every team that is not Hidden and has played
a career match. A past (Hidden) team has no rank and no line. The career table on
Standings also lists past teams, so a team's row number there can be a different
number. A screen reader hears the rank once, from the pill. The line and the pill are not
there while a corrected result leaves the rank open.

Stats & Report Card holds the season breakdown, the detailed stats and the report
card one under the other, each with a plain heading. They have no toggles of
their own (since 2026-12-23; before, each was a toggle inside the toggle). The
Season / Career choice on the report card is always in view.

The Core tab's tile there reads **Win %** and the Game
tab's tile reads **Game Win %** (changed 2026-11-10; they read "Win Percentage"
and "Game Win Percentage", which were cut off in a half-width tile on a
320-pixel phone). Inside Career & Achievements, **Records by Division** shows
the team's record against each division tier. A regular-season match counts under the opponent's
division, a playoff match under the bracket it was played in. **A playoff bye does
not count**: it is not in the career record, the playoff record, the sweep rate
or the division records (since 2026-12-23; before, a bye counted as a win in the playoff and division records
but not in the career record, so the division records could add up to more wins).
The card says so in one line. A game against a team that later
dropped out (moved to Hidden) is filed under the division that team played in.
The same holds for the division cards in the advanced stats. Below 640 pixels the three cards
are one per row; from 640 pixels up they sit side by side (changed 2026-11-10;
before, three cards in one row were cut at 320 pixels). The opponent history
dialog and the phone head-to-head cards in Matchups & Rivalries are described
in [head-to-head](../history/head-to-head.md).

Nothing is focused on arrival. The page opens at the top, whatever the scroll
position of the page the user came from. Back and Forward are different: see the next
section.

### Leave without changing anything

Nothing is stored. Back and Forward return to the page as it was left: the open and
closed sections, the search and the sort of the opponent list, the scroll position (one for each visit), and
focus on the control that was pressed (2026-12-27; before, all of it was lost). Coming
back by a link, or a reload, gives the default arrangement again. The section last chosen
on the section bar is in the address as a hash; see **URL state** below.

### Begin editing

There is nothing to edit. A player who is approved on this team edits its name
and picture somewhere else entirely, on [`my-team.md`](my-team.md). Nothing on
this page says so and there is no link to it.

### While editing

Not applicable. Opening and closing sections is the whole of the interaction,
and each is immediate and local.

The section bar at the top appears once the page is scrolled past about 200
pixels and disappears when it is scrolled back. It starts on Overview, then highlights
whichever section is currently under the top of the window. Pressing one of its
buttons scrolls smoothly to that section. For Stats, Matchups and Career the
section is still **closed**, so the user arrives at a folded heading and has to
open it; the address now names that section, so a reload opens it.

### Submit

Nothing is submitted. Every write that touches this team happens elsewhere.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Changed while editing                                                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role      | No effect at all. A visitor, a player, and an admin see the same page with the same sections and the same numbers. There is no edit control here for anyone.                                                                                                                                                                                                                                                                                                                                                       | No effect.                                                                                                                                                           |
| The record's state   | A hidden team's page renders normally. A team with no players shows "No players registered". A team with no completed matches loses the last-match line. Its Match History says one of three things: "Last played in Fall 2026" with a link to that season (it played before), "No match history" (it never played), or "No matches this season. We couldn't load this team's past seasons." (the read failed). A team with no badges shows nothing in the header, and reads "No titles or badges yet." in Career. | Numbers change under the user on a refetch. Sections already open update; sections still closed will simply be current when opened (Player Stats is already loaded). |
| The season's state   | The header, the Overview cards, the roster, and the Match History are all the **active season**. Career, badges, and the advanced stats look across every season. Nothing on the page marks which is which.                                                                                                                                                                                                                                                                                                        | A season changeover empties the record and the match history at the next refetch, while the career numbers stay.                                                     |
| Viewport             | On a phone the logo is smaller, the breadcrumbs are replaced by a single Back button, and the section bar scrolls sideways. Badges are bigger and open a dialog on tap; on a wide screen they show a tooltip on hover.                                                                                                                                                                                                                                                                                             | Re-flows on rotation.                                                                                                                                                |
| Keys the app honours | No shortcuts. Tab reaches Back, then each section header in turn, then whatever is inside an open one.                                                                                                                                                                                                                                                                                                                                                                                                             | Enter or Space opens the focused section. Escape closes a badge dialog.                                                                                              |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | While editing or submitting                                                                                                                                                                                                |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on this page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Closes an open badge dialog. Nothing else.                                                                                                                                                                                 |
| In-app navigation away, or switching tab within the page    | Which sections were open is kept for Back and Forward only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | No effect; nothing is ever in flight from this page but reads.                                                                                                                                                             |
| Browser back or forward                                     | Leaves the page. Coming back by a link gives a fresh page in the default arrangement, with no memory of what was opened. Coming back with Back or Forward gives the page as it was left (see [Leave without changing anything](#leave-without-changing-anything)). Back from here goes one step back in the history, so `/teams` comes back where it was left, except when the list's data arrives late: the restore stops watching after one quiet second, three at most, so content that arrives later can move the page. The breadcrumb link to Teams opens the list at the top, because it is a new navigation rather than a history move. | Same.                                                                                                                                                                                                                      |
| Reload, or the tab closed                                   | The page rebuilds from the database in the arrival arrangement: Match History open once the team has played a match this season (before that, Career & Achievements opens instead, unless the address names a section), plus the section named in the address, if there is one.                                                                                                                                                                                                                                                                                                                                                                | Same.                                                                                                                                                                                                                      |
| Network lost mid-request                                    | The page stays a skeleton indefinitely, or shows a retry card if the read fails outright. There is no message that the network is the problem.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | An open section that has not loaded shows its own retry card; the Advanced Stats block offers "We couldn't load advanced stats. Please try again."                                                                         |
| The request fails or times out                              | Reads are retried once. A failed team read gives the retry card; only a team that genuinely does not exist gives **Team Not Found**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | As above, per section.                                                                                                                                                                                                     |
| The session expires                                         | No effect. Every part of this page is public.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | No effect.                                                                                                                                                                                                                 |
| The same record changed in another tab, or by another user  | No realtime. A confirmed score reaches the next match, the last-match line, Match History and the record of an open page within a minute on league night (2026-12-26; the record since 2026-12-27).                                                                                                                                                                                                                                                                                                                                                                                                                                            | Same. Match history and the team's own figures (record, power score) are treated as never fresh, so they update on the next mount or tab return (the figures since 2026-12-27); the rest waits for the five-minute window. |
| Browser autofill or a password manager writes into the form | No effect. There are no fields.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | No effect.                                                                                                                                                                                                                 |
| The window loses focus                                      | Nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | **Returning refetches the match history and the team's own figures immediately, and everything else if it is over five minutes old.** Numbers in an open section can change under the user.                                |

After a reload the page is rebuilt from scratch in the default arrangement. The only
part of the arrangement that survives it is the section named in the address
(`#career`), which opens again. Back and Forward keep all of it.

## Interactions with other systems

**Permissions and roles.** None. This is the largest page in the app with no
role behaviour of any kind. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** Mixed, and unmarked. The top of the page and the match
history are the active season; the career section and the badges are not. See
[`foundations/seasons.md`](../foundations/seasons.md).

**Validation and error display.** No input. Section-level failures appear as
in-place retry cards rather than toasts. If the career numbers fail to load and
there are none to show, the Career card says "We couldn't load career
statistics. Please try again." and has a Retry button. It no longer says "No
career statistics available", which now means the read worked and the team has
no career numbers yet. If a refresh fails while old numbers are on screen, the
old numbers stay.

**Unsaved changes.** None exist.

**Optimistic updates and rollback.** None.

**Realtime.** None.

**Offline.** A page already loaded stays. A section not yet opened will fail to
load when opened, with a retry card.

**Toasts and notifications.** None. This page never raises a message.

**URL state.** The team is in the address, and so is the section: tapping a
button on the section bar writes `#matches`, `#stats`, `#h2h`, `#career` or
`#performance` in place of the current entry, so Back leaves the page rather than
walking back up it. Opening one of those addresses scrolls to that section and
opens it, once the team has loaded. An address naming something that is not a
section is ignored.

The section is read **once, on arrival**. Moving around the page afterwards
changes the address but never reopens anything under the reader. How far the page
is scrolled is still not in the address.

**On a phone.** A single Back button replaces the breadcrumbs. On a wide
screen there is no Back button: the breadcrumbs do that job. The section bar
scrolls sideways rather than wrapping. Badges are tapped for a dialog rather than
hovered for a tooltip. The rank pills on the Career tiles ("2nd") are 12 pixels
and fit their tile at 320 pixels; "of N current teams" is in a hover tooltip for a
sighted reader and is read out by a screen reader. For the Career Power Score it is
also a visible line. The page does not reserve
space at the bottom for the fixed bottom bar the way the pages built on the
shared layout do; see
[Open questions](#open-questions-and-verification).

**On a wide screen (2026-12-20).** When the page has 1,024 pixels of room for
its content (a window about 1,100 pixels wide or more), the top of the page is
two columns instead of one centred stack. On the left: the logo beside the
name, the division, the last match and the badges, read from the left. On the
right: the next match and the two cards (or last season's). So the record and
the Power Score are in the first screen. Below them the page is one column, as
before. A phone, a tablet and a 1,024-pixel window keep the centred stack. The
order on the page does not change, so a screen reader and the Tab key meet the
name, then the next match, then the cards, as before.

**Accessibility.** Each section is a landmark with a heading tied to it, and the
section bar is marked as navigation with the current section flagged. The bar
appearing and disappearing on scroll is not announced. Icons are hidden from
screen readers.

**Side effects the user can notice.** Only pageviews. Opening a section fetches
data and writes nothing.

## Edge cases

- **Team Not Found means two different things.** A name that matches nothing and
  an id that matches nothing both give "Team Not Found — The team you're looking
  for doesn't exist." with a **Back to Teams** button. A read that failed gives
  the retry card instead.
- **Renaming a team changes its address.** Every existing link and bookmark to
  the old name lands on Team Not Found, silently. Nothing redirects.
- **Two teams whose names reduce to the same address collide.** The first match
  by name order wins and the other team is unreachable by name. Its id still
  works.
- **A tie in the last match reads T.** The letter comes from the recorded
  winner: W, L, or T when the match was completed with no winner. Beside it
  are the game wins, or FINAL when they were not recorded or do not agree with
  the result (`src/utils/matchResult.ts`).
- **The last-match line links to the opponent by name.** If the opponent is
  missing it reads "Unknown" and links to a page that does not exist.
- **The section bar's buttons scroll to closed sections.** Three of the five
  (Stats, Matchups and Career) land the user on a folded heading. Overview lands on
  the cards and Matches on a section that is already open.
- **Back depends on how the page was opened.** In the app it goes one step back
  in the history, so the page the user came from comes back (the standings came
  back where they were left in the 2026-11-05 test). A team address typed by
  hand, reloaded, or opened from outside the app has nothing of ours behind it,
  so the page's own Back button goes to the teams list.
- **Badges are not filtered by season.** Every badge the team has ever earned is
  in the header row and the Career section, so a badge from three seasons ago
  sits beside one from last week with only its tooltip to tell them apart.
- **The header shows at most eight badges** and the Career section at most
  twelve, each with a "+N" marker for the rest. There is no way to see the rest.
- **Player Stats disappears rather than being empty.** A team with no
  live-scored rounds has no such section, and nothing says the feature exists.

## Open questions and verification

- **The page does not reserve space for the phone's bottom bar.** It does not use
  the shared page layout that adds that padding, so the last of its content can
  sit behind the fixed bar on a small screen. `/compare` has the same shape; see
  [`compare-teams.md`](compare-teams.md). **May be worth treating as a bug rather
  than documenting.**
- Resolved: **a failed read is no longer indistinguishable from a missing team.**
  A failed read now shows the retry card; a team that genuinely does not exist
  still gives Team Not Found.
- Not confirmed by hand: whether renaming a team really does break its old links
  in production, or whether something outside the app redirects.
- Not confirmed by hand: what the section bar does on a very narrow screen, where
  five buttons cannot fit and the bar scrolls sideways.
- Not confirmed by hand: how long the whole-page skeleton lasts in practice,
  given it waits for three reads to finish.
- Not confirmed by hand: what the Advanced Stats and Report Card blocks show for
  a team with exactly one season played.
- The page's own test replaces every section with a stub, so the contents listed
  above are read from the components rather than from a passing test.
- Assumption: sections are closed by default to keep the first view short and to
  avoid fetching data nobody asked for. The code says the second part; the first
  is inferred.

Verified against `717rec` commit `ea5c8f4`, except the failed-read behaviour
above, which was changed after that commit. The Win % and Game Win % labels and
the one-column Records by Division came in the Wave 5 phone polish
(2026-11-10). They were measured in headless Chromium with fake data at 320 and
390 pixels.
The scroll behaviour changed after that commit: a link now opens the new page at the top ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured in a real browser against fake data on 2026-11-05; see [navigation](../foundations/navigation.md#open-questions-and-verification).
The restore of the scroll position on Back to `/teams` changed again on this branch (not yet live), as part of the same follow-up ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured by script only, on 2026-11-06 (fake data, headless Chromium, 390 pixels wide), and no person has run it by hand: the page came back within 1 pixel in 5 of 5 runs at an offset of 304 pixels, and the code before the change also gave 5 of 5 there. In the 2026-11-05 test it landed at the top. The script did not scroll the team page, and data that arrives late was not tried on `/teams`. Safari, iOS and real phones were not tested.
