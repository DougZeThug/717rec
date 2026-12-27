# Head to head

## Summary

Head to head is one team's record against one other team. It answers "how do we
do against them?" and it answers it **across every season the two have ever
played**, regular season and playoffs together. It is one of the few numbers in
the app that is not scoped to a season.

It has no page of its own. It appears in three places: a **Matchups & Rivalries**
section on a team's page, a one-line summary on every match card in the schedule,
and the series ticket at the top of the [two-team comparison
page](../teams/compare-teams.md#the-simple-case). The team page is the full version
and is what this document describes; the other two are the same numbers, shortened.

Nothing here can be written. Every control is a filter, a sort, or a way of
opening more detail.

## The simple case

The user opens a team's page and scrolls to a closed section headed **Matchups &
Rivalries**. Pressing it opens the section and fetches the team's record against
every opponent it has met.

At the top are up to three cards — Top Rival, one for a matchup the team wins,
and one for a matchup it loses — each naming an opponent and an all-time record.
Each card is a link to that opponent's team page, so it can also be opened in a
new tab or long-pressed to copy (it was a button until 2026-12).
Under them is a table, one row per opponent: name, wins and losses, win
percentage, matches played, game record, and when they last met: a month ("October
2026") or a season's playoffs ("Fall 2026 playoffs"). It is sorted by wins, most
first.

A search box filters the list by opponent name as the user types. Pressing a
column heading sorts by it; pressing the same heading again reverses the order.
An **Export CSV** button downloads whatever is currently on screen.

Pressing **View Details** on a row opens a dialog headed "Head-to-Head vs
{opponent}": the match log. The team whose page this is always stands on the left:
"Alpha 7–7 Beta", then "14 matches · Games 18–16". A tie adds a third number
("7–7–1"). The opponent's name is a link to its team page; pressing it closes the
dialog. Three buttons choose what is listed: **All**, **Regular** and **Playoffs**.
Each prints its own record under its name ("Playoffs 1–8"). The score and the games
follow the choice. The buttons stay in place when the list gets shorter: the list keeps the
height it had under All, with empty space below (2026-12-27; before, the dialog moved and
the buttons with it). Under them is one row per match. When All holds both kinds, each
kind stands under its own heading with its count: "Regular season · 10", then
"Playoffs · 4". Only the rows scroll, so the teams, the buttons and the close button
stay in view (changed 2026-12-26). Escape or the close button dismisses it.
While the history loads, the dialog opens at once with its title and "Loading
matches..." (changed 2026-11-10). Before, nothing appeared until the history
arrived, so the tap seemed to do nothing.

On a phone each opponent is a card. Its wins ("3W") are green and its losses
("2L") are red, at 4.5:1 or more in the light and dark themes (changed
2026-11-10; the light green was under 4.5:1).

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> closed
    closed --> loading : press Matchups & Rivalries
    loading --> list : records arrive
    loading --> failed : the request is refused
    loading --> none : the team has never played anyone
    list --> list : type in search, or press a column heading
    list --> details : press View Details
    details --> list : Escape, or close
    list --> closed : press the section heading again
```

### Arrive

Nothing is fetched while the section is closed — the section's contents do not
exist until it is opened, so a user who never opens it never asks the league for
this data.

Opening it sends one request for the team's record against every opponent, and a
second to look up those opponents' names and logos. While they are in flight the
section shows "Loading records...".

If the request is refused the section shows the shared section error:
"Head-to-head records could not load", a short reason, and a **Try again**
button that reads again (2026-12-20; before, it read "Error loading head-to-head
records" in red, with no reason and no retry button).

If the team has played nobody, the section shows crossed swords and "No
head-to-head records yet — Records will appear after playing against other teams".

Otherwise the rivalry cards and the table appear together. The search box is
empty and **is not focused**. The sort starts on wins, highest first.

Nothing is recorded by opening the section.

### Leave without changing anything

Nothing is stored. The search text, the sort order and the open section come back with
Back and Forward, with focus on the row that was pressed, also when the user left through
a link in the match log (2026-12-27; before, they were lost). A new visit, or a reload,
starts with an empty search, the default sort and a closed section, unless the address
holds `#h2h`.

### Begin editing

There is nothing to edit. The nearest equivalent is the first keystroke in the
search box or the first press of a column heading.

Neither is announced, neither is stored, and neither changes the URL. The list
re-orders or shrinks under the user immediately, with no loading state, because
all of it is already in the browser.

### While editing

Typing filters the rows to opponents whose name contains what was typed,
ignoring capitals. There is no delay and no request — the filter runs on every
keystroke against the list already fetched. When nothing matches, the table is
replaced by `No opponents found matching "..."` quoting the search text.

Pressing a column heading sorts by that column, highest first. Pressing the same
heading again reverses it. There are five sortable columns: Opponent, W-L, Win%,
Matches, and Game W-L. "Last Met" is **not** sortable, which is the one column
a user is most likely to want in order.

On a phone the column headings are gone and a dropdown replaces them with four
fixed choices: Most Wins, Best Win%, Most Matches, and Name A-Z. The other
orderings cannot be reached from a phone at all.

**Export CSV** downloads the rows as they are currently filtered and sorted, named
after the team and today's date. It sends nothing to the league.

### Submit

There is no submit. The only two actions that go anywhere are the CSV download,
which is entirely local, and **View Details**, which opens the per-opponent
dialog.

The dialog asks the league for every match between the two teams, and then for the
season and round of the playoff matches. It opens at once with "Loading matches...".
If the list cannot be read it says "Match list could not load", with a reason and a
**Try again** button (2026-12-26; before, nothing opened).

Each row starts with W, L or T for the team on the left and ends with the games won,
that team's first ("2–1"). It reads "FINAL" when the game counts are missing or do
not agree with the winner. Between them:

- A regular season match shows its date, then "Regular season" and the location.
- A playoff match shows its round, then its season: "Winners round 1", "Fall 2025".
  The rounds are "Winners round N", "Losers round N", "Grand final", "Bracket reset"
  and "Play-in". **It never shows a date**, because the league stores the day the match
  was set up, not the day it was played. A playoff match with no bracket or no
  season shows no season name.
- After the season, a playoff row can say what the match did, from the side of the team
  on the left (2026-12-26):
  - Two grand finals between the same teams in one bracket. The first reads "Grand
    final" and **Forced a reset** ("Had to play a reset" for the other team). The second
    reads "Bracket reset" and **Won the title** ("Lost the title").
  - One grand final reads "Won the title" or "Lost the title" only when its winner is
    the bracket's stored champion. It never says that there was a reset.
  - A winners' side match reads "Dropped to the losers’ bracket" ("Sent them to the
    losers’ bracket") only when the two teams met again later in the same bracket.
  - When the records do not show which of two finals came first, both rows read only
    "Grand final" and the season, with a link: **See the season in History**.

Regular season matches come first, newest first. The playoff matches follow, newest
season first, and the last match of a bracket first.

Closing it discards nothing, because nothing was entered.

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                                                    | Changed while editing                                                                                                                                                           |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role (visitor, player, admin)           | No effect. All three see identical numbers and identical controls. Head to head is public.                                                                                                                        | No effect. Signing in or out does not change what is shown.                                                                                                                     |
| The record's state                                 | An opponent met fewer than three times gets no rivalry label. An opponent never met does not appear at all — the row simply is not there.                                                                         | A match being completed elsewhere does not appear here until the section is opened again.                                                                                       |
| The season's state (active, archived, playoffs on) | **No effect, and this is the point.** Head to head spans every season, including archived ones, and counts playoff meetings alongside regular-season ones.                                                        | No effect.                                                                                                                                                                      |
| Viewport                                           | On a wide screen the records are a table with sortable headings and a View Details button per row. On a phone they are cards with a coloured left edge, a sort dropdown, and the whole card acting as the button. | Crossing the width swaps the layout and keeps the search text and the sort.                                                                                                     |
| Keys the form honours                              | Tab reaches the search box, the sort dropdown or headings, Export CSV, each opponent name, and each View Details button. Enter and Space on an opponent name go to that team's page.                              | Escape closes the details dialog. **Escape does not clear the search box** — it is a plain text field, so the only way to see every opponent again is to delete what was typed. |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                           | While editing or submitting                                                                                                                                                    |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Escape, or a Cancel button                                  | No effect. There is no Cancel here.                                                                                                             | Escape closes the details dialog and returns focus to the button that opened it. It does nothing in the search box. Neither cancels a request.                                 |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                                | The search text and sort order come back with Back or Forward, and are gone on a new visit. There is nothing to save, so nothing is at risk. A request in flight is discarded. |
| Browser back or forward                                     | Returns to the previous page. On return the section, the search, the sort and the focus are as they were left (2026-12-27).                     | Same as navigating away. The dialog does not add a history entry, so Back from an open dialog leaves the team page entirely rather than closing the dialog.                    |
| Reload, or the tab closed                                   | The section is closed (open, if the address holds `#h2h`) and everything is fetched again from scratch.                                         | The search, the sort, and the open dialog are all gone. Nothing was pending.                                                                                                   |
| Network lost mid-request                                    | The section shows "Head-to-head records could not load", a reason and Try again.                                                                | The dialog shows "Match list could not load", that you are offline, and Try again.                                                                                             |
| The request fails or times out                              | Retried once, then the error with Try again. The rivalry cards above simply do not render, so the section looks half-broken rather than failed. | As above.                                                                                                                                                                      |
| The session expires                                         | No effect. Every read here is public.                                                                                                           | No effect.                                                                                                                                                                     |
| The same record changed in another tab, or by another user  | No effect. There is no realtime here. A match completed while the page is open does not change these numbers.                                   | No effect. The records are held for five minutes and are deliberately **not** refetched on returning to the tab or on remounting.                                              |
| Browser autofill or a password manager writes into the form | The search box is a plain search field and is not offered anything to fill.                                                                     | Same. If something did fill it, the list would filter with no other consequence.                                                                                               |
| The window loses focus                                      | No effect.                                                                                                                                      | No effect. This is one of the few places in the app that explicitly refuses to refetch on focus, so the numbers stay exactly as loaded.                                        |

After any interrupt the user is left with whatever the page holds. Nothing here
can be half-done, because nothing is ever written.

## Interactions with other systems

**Permissions and roles.** None. Head to head is readable by anyone, signed in or
not, and there is no control on it that any role lacks.

**Season scoping.** None, deliberately. This is career data. There is no way
anywhere in the app to ask "how did we do against them _this_ season"; see
[`../foundations/seasons.md`](../foundations/seasons.md#what-is-scoped-to-a-season-and-what-is-not).

**Validation and error display.** Nothing is validated. A failed read shows
what did not load, a reason and **Try again**, in the section and in the dialog.

**Unsaved changes.** Not applicable. There is nothing to save.

**Optimistic updates and rollback.** None.

**Realtime.** None. A match finishing does not move these numbers on an open
page.

**Offline.** The section cannot load. The details dialog opens and says that you are
offline, with **Try again**; a list opened in the last ten minutes still shows. The CSV
export still works, because it uses what is already in the browser.

**Toasts and notifications.** None at all. Every failure here is a line of text
inside the section, and the CSV download is silent.

**URL state.** The section can be linked to as `#h2h`, which opens it on arrival;
the Matchups button on the team page's section bar writes that. The search text,
the sort order, and the open dialog are invisible to the URL, so none of them can
be linked to.

**On a phone.** The table becomes a card list, the sortable headings become a
four-choice dropdown, and the Export button shrinks to "CSV". The details dialog
is almost as wide as the screen. Its rows scroll inside it; with very large text the
whole dialog scrolls too. Its three buttons are at least 44 pixels high. The search box has its own
line when it does not fit beside the sort and CSV controls, for example on a phone or
with large text (2026-12-26).

**Accessibility.** The opponent name is a link with a label reading "View team
details for {name}", so it works by keyboard and opens in a new tab too (2026-12-27; before,
a button). The details dialog is a real dialog: focus is trapped and returns to
the button that opened it, except after the opponent's link, which opens a new page.
The rows are a named region, "Matches", that the arrow keys can scroll. A screen reader hears the score as "7 wins, 7 losses
against" between the two names, and each row as "Win, 2 to 1". The rivalry labels
are colour-coded but also carry their words, so colour is not the only signal.

**Side effects the user can notice.** None. Nothing is written and no email or
notification results from anything on this surface.

## Edge cases

- **The details dialog marks each match W, L or T.** A match completed with no
  winner reads **T**. The team page's last-match line still has no third state
  and reads a tie as **L**; see [`../teams/team-details.md`](../teams/team-details.md#edge-cases).
  This bullet previously reported the W and L badges as inverted whenever the
  team was named first in a fixture. That was real, and is fixed — see B-38 in
  [`../bug-triage.md`](../bug-triage.md).
- **The dialog lists at most 20 matches.** With 20 matches in the list there can be
  more, so the three buttons go away, the dialog says "The newest 20 matches", and the
  score and games come from the full record. The headings then have no count, and no row
  says what a playoff match did, because its other half can be missing. The most any pair had in December 2026
  was 16.

  > Technical note: the limit is in the database function `get_opponent_match_history`.

- **The playoff read can fail alone.** The dialog then cannot tell a playoff match
  from a regular one. It hides the three buttons, the dates and the words "Regular
  season" and "Playoffs". The score, the games and the results stay.
- **The dialog can count more matches than the table.** The dialog counts ties. The
  record in the table and on the Compare ticket holds decided matches only.
- **"Last Met" never takes a date from a playoff match.** A playoff match stores the day
  its bracket row was made, not the day it was played. When the last meeting was in the
  playoffs, the table, the phone cards, the CSV and the comparison page name the season:
  "Fall 2026 playoffs". A regular season match gives its month and year. In the same
  season the playoffs count as later. When that extra read fails, the column shows "-"
  and the rest of the table stays (2026-12-26; before, 141 of 719 pairs showed the month a
  bracket was made).
- **Pressing an opponent's name goes to that opponent by identity.** The address
  it opens is the opponent's id rather than their name, so a team that has been
  renamed, or two teams whose names reduce to the same address, still land on the
  team that was pressed. The address bar shows the id rather than the readable
  name on this one route, as it already does from the home page team cards.
- **An opponent never played is not "0-0", it is absent.** Only meetings that
  happened produce a row. On a match card the same absence is shown as "First
  meeting", which is the only place the app says so out loud.
- **Two opponents with the same name break the list.** Rows are identified by
  opponent name rather than by team, so duplicates can collapse into one another.
- **Sorting by "Game W-L" sorts by game wins only.** Game losses are ignored, so
  the order is not the order the column appears to promise.
- **The rivalry cards can be missing while the table is fine.** They need three or
  more meetings to classify anything, so a team early in its first season sees the
  table with no cards above it and no explanation.

## Open questions and verification

- **Confirmed against real data: the percentage scale is correct.** The view
  `v_head_to_head` stores `win_pct` on a 0-to-100 scale, to one decimal, and
  every consumer reads it that way. An earlier draft of this document claimed the
  opposite, from a superseded migration; both findings were withdrawn. See B-06
  in [`../bug-triage.md`](../bug-triage.md) for the evidence.
- **Confirmed against real data (2026-12-24): playoff game counts are correct.**
  In all 513 decided playoff matches the winner holds the higher game score, and
  the view adds each side's games to the right team. An earlier draft of this
  document said the losing team got the winner's games. That was read from an
  older migration.
- Not confirmed by hand: what the schedule's match-card line shows while its own
  batched request is still in flight, and whether it and the team page can
  disagree about the same matchup at the same moment.
- Not confirmed by hand: whether the CSV opens cleanly in a spreadsheet, given
  team names containing commas and apostrophes.
- Assumption: head to head is intended to be career-wide everywhere it appears.
  Nothing in the interface says so, and a user could reasonably read the numbers
  on a team's page as this season's.

Verified against `717rec` commit `ea5c8f4`. The dialog's loading view and the
phone card colours changed in the Wave 5 phone polish (2026-11-10); they are
pinned by tests, and the colours were measured in headless Chromium.
