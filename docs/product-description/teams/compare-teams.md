# Compare two teams

## Summary

`/compare` puts two teams side by side. It starts with the record between the two
of them, printed as one ticket, then works down a fixed list of numbers, marking
which team is ahead on each one.

Everything on it is **career**, not this season. Win percentage, power score,
strength of schedule, playoff record, and the records against each division are
all across every season the two teams have played, and the head-to-head is
all-time. Only the heading over the first block of numbers says so.

Its selections are kept in the address, so a comparison can be linked to and
shared. It is also not in the navigation
anywhere: the ways in from inside the app are a small icon on a standings row and the
"Compare with another team" line on a team's page (2026-12-23), which both arrive with
one team already chosen, and Help's Quick Navigation, which arrives with none.

## The simple case

A user opens the standings, hovers a team's row, and presses the small scales
icon. `/compare?team1=…` opens with that team in the left dropdown and the right
one empty, under the words "Select the second team to start comparing".

They pick a second team. The page fills with the **series ticket** and three
blocks: **Career Statistics**, **Playoff Performance** and **vs Division Tiers**.

The ticket has the look of a rivalry ticket on
[Insights](../stats/insights.md). Its heading reads "Series tied" or "{team}
leads the series". Under it are both logos and names with the score between them
("7–7"). Below the tear line it says "14 decided matches", "Games 18–16", "Last
met October 2026" and "Playoffs included." It prints the month and no day. When the
last meeting was in the playoffs it names the season, "Last met Fall 2026 playoffs",
because the league stores the day a playoff match was set up, not the day it was
played (2026-12-26). "14 decided matches" is a button: it opens the list of those
matches, the same dialog as **View Details** in [Head to
head](../history/head-to-head.md#submit), with the left team on the left
(2026-12-26). Each logo and name is one link to that team's page (2026-12-27). Every comparison of two teams shows the ticket (changed
2026-12-24; before, the names were a header at the top and the record between
the teams was the last block).

"Career Statistics" starts with **Match Record**, the career wins and losses that
used to sit under each name. Each block repeats both names over the columns, because
the ticket has scrolled away by the second block on a phone. In each row of the three blocks the leader's number
is drawn in the accent colour and the other is plain. When a result was corrected after its
season closed, the figures follow the [team page's rule](team-details.md) (2026-12-30): they
count the new result, or read "Under review". A row with a figure under review has no leader
and no rank pill for that team, and one line under the ticket says why. The
address becomes `/compare?team1=…&team2=…`, which can be copied and sent.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : arrive at /compare
    loading --> empty : the team list arrives, nothing chosen
    loading --> failed : the team list cannot be loaded
    failed --> loading : press Try Again
    empty --> one_chosen : choose a team, or arrive with one in the address
    one_chosen --> comparing : choose the second team
    comparing --> comparing : press Swap, or change either team
    comparing --> one_chosen : the address named a team that cannot be offered
```

### Arrive

The whole page waits for the league's team list before drawing anything. Until
it arrives the screen is empty apart from a centred "Loading teams...". If the
list cannot be loaded the page is replaced by a card reading "We couldn't load
the teams. Please try again." with a **Try Again** button, and there is no way to
use the page at all.

Once the list is there the page draws its heading, two dropdowns, and a swap
button between them. The swap button is dead until at least one team is chosen.

Then the address is read. `team1` and `team2` are team ids. Each is matched
against the list and, if found, selected. The address is **left untouched until
that has happened**: the team list arrives after the page mounts, so writing the
still-empty selection back to the address would erase the very ids the page is
waiting to read. **The list has hidden teams removed**, so a link naming a hidden
team finds nothing, that side stays empty, and the address is then rewritten
without it. Nothing tells the user their link lost half of itself.

Nothing is focused. Neither dropdown has a default.

**With no team chosen** (2026-12-30; before, a large note repeated what the dropdowns
say) the page shows one of two things under the dropdowns:

- **The closest rivalry, as a ticket.** It is the first ticket of
  [Insights](../stats/insights.md), with the same rule and the same numbers: "14
  decisions · 1 tie". It opens those two teams here. It shows only when this visit has
  already read the league's results, on Insights or in the Record Book. When one of
  its teams is hidden now, the next ticket takes its place.
- **One line**, "Pick two teams to see how they match up.", in every other case, also
  while the ticket's code loads. Between seasons a link to the rivalries on Insights stands
  under it (`/insights#rivalries`; it lands on that heading, not at the top, since 2026-12-30). While a season runs Insights has none, so there is no link. There is also no link
  when the results were read and there is still no ticket to show.

The page never asks for the league's results itself, because that read is large. The
ticket does not fill the dropdowns, and it goes away with the first team chosen.

### Leave without changing anything

Nothing is recorded. The selection lives in the address and in the page only; no
preference is kept, and returning to `/compare` with no query gives two empty
dropdowns.

### Begin editing

Choosing a team in either dropdown is the whole of it. There is no form, no
draft, and no dirty state — the selection _is_ the state, and it takes effect
immediately.

Each dropdown leaves out whatever the other one has chosen, so the same team
cannot be put on both sides.

### While editing

Every change rewrites the address at once, **replacing** the current history
entry rather than adding one. Changing teams six times therefore leaves one entry
in the browser's history, and Back leaves the page rather than stepping through
the comparisons.

While the two teams' numbers are being fetched the ticket and the blocks are replaced by a
centred "Loading comparison...". The dropdowns stay live throughout.

**Swap** exchanges the two sides. It is a display change: no number changes
value, only which column it is in, and the score on the ticket turns round ("7–5"
becomes "5–7"). The heading still names the same leader.

### Submit

Nothing is submitted. This page only reads.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                   | Changed while editing                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| The user's role      | No effect. A visitor, a player, and an admin see the same page and the same numbers.                                                                                                             | No effect.                                                                     |
| The record's state   | A hidden team cannot be chosen and cannot be loaded from a link. A team with no completed matches shows zeros throughout and "No series yet" on the ticket.                                      | A team hidden elsewhere stays selectable until the list refetches.             |
| The season's state   | No effect on the numbers, which are career. The team list itself is not season-scoped either.                                                                                                    | No effect.                                                                     |
| Viewport             | The two dropdowns stack with the swap button between them; on a wide screen they sit side by side. Every comparison row stays three columns at every width, so long values are tight on a phone. | Re-flows on rotation.                                                          |
| Keys the app honours | Tab reaches the first dropdown, the swap button, then the second dropdown, then the two team links and the number of decided matches on the ticket.                                              | Enter or Space opens a dropdown; arrow keys move through it; Escape closes it. |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                      | While editing or submitting                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on this page.                                | Closes an open dropdown. There is no way to clear a chosen team once it is chosen — the dropdowns have no "none".                                                                                                                                                                                                                                                                                                                                                                                        |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                           | Nothing is lost either: the selection is in the address, so the browser's own history holds it.                                                                                                                                                                                                                                                                                                                                                                                                          |
| Browser back or forward                                     | Leaves the page.                                                           | **Back leaves the page rather than undoing a selection**, because every change replaces the history entry instead of adding one. Coming back, or forward again, returns to the last comparison, as often as the user likes, also when it is opened from a link inside the app (2026-12-27; before, that Back lost both teams and the page could stop with an error). Focus returns to the control that was pressed: the team link, or the number of decided matches when a link in its list was pressed. |
| Reload, or the tab closed                                   | Gives two empty dropdowns.                                                 | **The comparison survives**, because it is in the address.                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Network lost mid-request                                    | The team list never arrives and the retry card appears.                    | The comparison stays on "Loading comparison..." with no error and no timeout.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| The request fails or times out                              | The read is retried once, then the retry card.                             | A failed career totals read replaces the three stat cards with "We couldn't load career statistics. Please try again." and a **Retry** button; the series ticket is unchanged.                                                                                                                                                                                                                                                                                                                           |
| The session expires                                         | No effect. Everything here is public.                                      | No effect.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| The same record changed in another tab, or by another user  | No realtime. A result entered elsewhere does not reach an open comparison. | Same, and more so than elsewhere: the series ticket is deliberately told **not** to refetch when the page is opened or when the tab regains focus, so an open page never refetches it at all and reopening within ten minutes reuses the cached record. See B-74.                                                                                                                                                                                                                                        |
| Browser autofill or a password manager writes into the form | No effect. There are no text fields.                                       | No effect.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| The window loses focus                                      | Nothing.                                                                   | Returning refetches the team list and the career numbers if they are over five minutes old. The series ticket does not refetch.                                                                                                                                                                                                                                                                                                                                                                          |

After an interrupt the address is the state. Anything the address holds comes
back; anything it does not, does not.

## Interactions with other systems

**Permissions and roles.** None.

**Season scoping.** None — deliberately. Every number is career. See
[`foundations/seasons.md`](../foundations/seasons.md) for what career means and
[`stats/power-score.md`](../stats/power-score.md) for why a career power score
and a season power score can disagree.

**Validation and error display.** No input to validate. A failed team list
replaces the page; a failed career totals read replaces the three stat cards
with a Retry message.

**Unsaved changes.** None exist.

**Optimistic updates and rollback.** None.

**Realtime.** None.

**Offline.** The page cannot be opened; the team list is the first thing it
needs.

**Toasts and notifications.** None. This page never raises a message.

**URL state.** Both teams are in the address as ids (`?team1=` and `?team2=`), so
a comparison can be linked to. Selections replace rather than push, so the
history does not fill up. Nothing is written to the address until the incoming
link has been read, so a shared link survives both the first load and a reload.

A link can also open the list of matches: `&matches=all` (2026-12-28). The lead story
on [Insights](../stats/insights.md#the-lead-story) uses it. While that list is open it
is part of the address: a press on the other team's name, then Back, finds the list
open again with the same filter, the same totals and the focus on that name. Closing
the list takes `matches` out of the address, and the page is ordinary Compare. So does
another choice of teams. The link can also name one match by its id (`&match=`,
2026-12-29). Then that row has an orange bar and the words "The match
you opened", the list stands at it, and it has the focus. A result on
[History](../history/past-seasons.md) and a score on a season card use this, so the right
match shows also when two teams met twice in one night. When the list does not hold the
match, it says "The match you opened is not in this list." The number of decided matches opens the list as before, and
that list is not in the address.

**On a phone.** The dropdowns stack. On the ticket each team keeps its own side
of the score: a long name wraps to more lines there, and one long word breaks. No
name is cut. The facts under the tear line wrap too. Each comparison row
keeps three columns, so a long record beside a percentile badge can be cramped. The page does not
reserve space at the bottom for the fixed bottom bar the way the pages built on
the shared layout do; see [Open questions](#open-questions-and-verification).

**Accessibility.** Both dropdowns are proper comboboxes and are reachable and
operable from the keyboard. Neither has a visible label — the placeholder "Select
Team 1" is the only text, and it is gone once a team is chosen — so each carries
a spoken name, "Team 1" and "Team 2", that survives a selection. The swap button
is icon-only and is named "Swap teams". Which side is ahead is shown by colour
alone, with nothing else marking it. The ticket's heading comes after the page
title, and a screen reader hears each team followed by its own wins ("Rail
Riders, 7 wins, Bag Bandits, 5 wins"), not the printed "7–5". A percentile badge shows only the rank
("2nd"); a sighted reader sees "of 27 current teams" only in its hover tooltip,
but a screen reader hears it as part of the badge. The number is the count of current
teams: Hidden teams are left out. Two stats rank a smaller group and say so: "of 8
current teams with a title" and "of 20 current teams with a playoff match". Closing the match list puts the focus back on the
button that opened it.

**Side effects the user can notice.** Only pageviews. Nothing is written.

## Edge cases

- **A link naming a hidden team silently loses it.** The address is rewritten
  without it and the page asks the user to choose that side again.
- **A link naming a team that no longer exists behaves the same way.**
- **A team cannot be un-chosen from the dropdowns.** They have no empty entry, so
  the way back to a blank page is to edit the address by hand: taking a team out
  of the address takes it off the page, and clearing the query empties both sides.
- **A link naming the same team on both sides keeps only the left one.** The page
  never compares a team with itself; the address is rewritten with the duplicate
  dropped.
- **The series ticket is deliberately excluded from the app's normal
  freshness rules.** `useOpponentHistory` sets `refetchOnMount: false` and
  `refetchOnWindowFocus: false`, with a five-minute stale time and a ten-minute
  cache time. So nothing refetches it while the page stays open, and reopening
  the page inside ten minutes shows the cached record without asking the server
  again. Only after ten minutes unobserved is the entry dropped and the next
  open fetches fresh. A match played minutes ago can therefore be missing from
  the ticket, and for as long as the page is left open. The tuning is
  deliberate — the comment reads "opponent history rarely changes". Recorded as
  B-74 and left as it is, a product call for the league.
- **The ticket says "No series yet" only when the teams have no decided match.**
  It prints "vs" in place of the score and "No decided matches between these
  teams yet." A read that fails draws the same ticket with "vs", headed "Series
  not loaded", and says "This record could not be loaded. It does not mean the
  teams have never played." Until B-73 both reasons read the same, so a failed
  read told two teams with a long history that they had never met.
- **Two teams that only tied have no decided match, and the tie can still be opened
  (2026-12-29).** The ticket reads "No series yet". A link to that one match opens the match
  list with the tie marked. A link to all the matches opens no list.
- **Match Record, Playoff Record and the three division records are compared on
  win percentage.** 2-0 in the playoffs is marked ahead of 3-9. A team with no games
  in a division tier rates 0 on that row, so it never wins it, and two records
  that rate the same leave neither side marked. Until B-70 the last four were
  compared on the wins alone, which marked 3-9 ahead of 2-0.
- **Strength of schedule is compared as higher-is-better**, so the team that has
  played the tougher opponents is marked as ahead on that row, and its
  percentile badge ranks the same way. **The app does not agree with itself
  about this.** Four places treat a high SOS as good: the power score, where it
  carries 45 of the 100 points and is described as "the term that rewards a hard
  schedule"; the percentile badge; this row's winner; and the Insights
  "Toughest Schedule" board, which presents it as an honour. One place treats it
  as bad: `getSosColor` paints 0.75 and above red and an easy schedule green. On
  the team page both opinions sit on the same line — a red number with a gold
  badge beside it. Recorded as B-69 and left as it is, a product call for the
  league.
- **A team with no career match carries no percentile badge.** It has not been
  measured, so it is given no rank rather than the bottom one. Until B-62 it drew
  a red "0%" pill on all four career rows, which read as worst in the league. The
  team page has always behaved this way; Compare now matches it.
- **Every career row but Match Record, and both playoff rows, carry a percentile
  badge.** Match Record is the same measure as the Win % row under it. Win %,
  Game Win %, Power Score, SOS, Sweep Rate, Playoff Record and Championships all
  show one. The three division records do not: no percentile is worked out for
  those. Before B-71 the sweep rate, the playoff record and the championship
  count carried none either, although two of the three were being worked out on
  every page load and shown nowhere.
- **A team with no playoff matches carries no playoff badge.** It is left out of
  the playoff ranking rather than counted as a zero, so it is given no rank
  rather than the bottom one.
- **The championship badge is only shown to teams that have won one**, and
  ranks them against each other. A team with no title carries no badge, the same
  way a team with no playoff match carries no playoff badge. Ranking the whole
  league instead put every title-less team on one shared bottom rank drawn in
  red, so an ordinary comparison showed two red pills reading "6th of 26" under
  a count of 0.
- **A tie on any row leaves neither number highlighted.**
- **The teams' initials are the fallback picture**: the first letter of each of
  the first two words, in capitals (Rail Riders "RR", Baggin' & Braggin' "BB",
  717 Crew "7C"), or the first two letters of a one-word name (Offdogs "OF"). A
  screen reader hears the team's name, not the letters. Two teams can still look
  alike (Rail Riders and Rally Rangers both read "RR") when neither has a logo.
  Changed 2026-12-21: it was the first two letters of the name ("RA"). The same
  initials are used wherever the app draws a team with no logo. Where a link
  already shows the name beside the logo (the Standings leaderboard, a team
  page's Next match, the weekly recap rows), the logo is not named, so a screen
  reader hears the name once (changed 2026-12-22). The same holds for the
  Schedule team cards on a phone, a team page's rivalry cards, the phone
  head-to-head cards, the Career rankings table, the join-team picker and the
  admin team grid for a night's slots (changed 2026-12-22).
- **The page is not in the navigation.** Only the standings link to it, only from
  a control that appears on hover, and always with the left-hand team already
  chosen.

## Open questions and verification

- **The page does not reserve space for the phone's bottom bar.** It does not use
  the shared page layout that adds that padding. `/teams/:teamId` has the same
  shape; see [`team-details.md`](team-details.md). **May be worth treating as a
  bug rather than documenting.**
- Not confirmed by hand: whether the standings' compare control is discoverable.
  It only appears on hover on a desktop row.
- Not confirmed by hand: what the percentile badges show for a league with very
  few teams.
- Not confirmed by hand: whether "Swap teams" is announced usefully in context;
  the button carries that name and an icon, with no visible text.
- Assumption: comparing career rather than season numbers is deliberate. The
  first block is headed "Career Statistics" and nothing offers a season view.

Verified against `717rec` commit `ea5c8f4`. The two team ids in the address, and
that they survive a reload, were checked in a real browser against fake data on
2026-11-05.
The two-line names (gone since the ticket, 2026-12-24), the darker light-theme badge colours (4.8:1 or better), the
blue text colour of the leading side and the spoken "of N teams" came in the
Wave 4 phone polish (2026-11-10). They were measured in headless Chromium with
fake data at 320, 390 and 1280 pixels, in light and dark.
Back and Forward were checked on 2026-12-27 in headless Chromium at 390 and 1280 pixels, with the league's
real public data: twice in a row, after a swap, and from Insights.
