# The playoffs page

## Summary

`/playoffs` is where the league's brackets live. It is a read-only page for
everybody except an admin: it lists the brackets for one season, grouped by
division, and opens one of them into a drawn bracket. With no season chosen
(the off-season: no season is being played) it lists every season's brackets,
grouped by season (see [The off-season archive](#the-off-season-archive)). It is the only page other
than live scoring that updates under the user without a refresh.

The page picks its own season. There is no "current playoffs" flag it reads on
arrival — a season in the address wins, then the season of the bracket the link
opens, then the season whose playoffs are still running, then the active season.
A season picker appears only when the league has more than one season on record.

This document owns arriving at `/playoffs`, choosing a season, choosing a
bracket, and every state the page can be in across a season. How the bracket
itself is drawn is owned by [`read-a-bracket.md`](read-a-bracket.md). The blind
draw is a different thing entirely and lives somewhere else; see
[`blind-draw-signup.md`](blind-draw-signup.md). Everything an admin does here is
in [`admin/run-the-playoffs.md`](../admin/run-the-playoffs.md).

## The simple case

A player opens `/playoffs`. The page shows a heading, "Playoffs", with no line
under it. A "Season:" dropdown sits under the heading. It is in the same place
on every screen size.

Below that is one card per division, strongest division first. Each card names
the division, says how many brackets it has, and lists them. Each bracket is one
row, and **the whole row is the button** (at least 44 px tall). On a phone, line
1 is the bracket's name and its status, line 2 is "View bracket →" on the right.
From 768 px it is one line: name | status | "View bracket →". The status reads
"Final" once the bracket is finished. In the season being played (its playoffs
are open, or it is the active season) it reads "In progress" or "Upcoming"
(before its first score), and the "View bracket →" mark is orange. Otherwise an
unfinished bracket reads "Not finished", because an old bracket that was never
marked complete is not live. The format shows under the name only when it is
not Double Elimination, the default.

Pressing a row replaces the list with the drawn bracket and adds
`?bracket=<id>` to the address. Pressing browser back returns to the list.

Out of playoff season the same page shows the same division cards, and each one
answers the question the reader actually has. Under the heading **"Projected
seeds"** the card lists every team in that division in seed order — rank, name,
and power score — followed by one line: "Brackets open after week 10. The order
follows the Power Score today. It can still change." Under the list is a link,
"See the full standings", to `/stats`.

The week number comes from the season's end date. A season with no end date on
record says "Brackets open when the regular season ends." instead, with no number.

This happens **only on the active season**. Power scores are the season being
played and carry no season of their own, so on any other season — and while the
rankings are still loading, or if they fail — the card falls back to the old
message, "No brackets yet for this division", and nothing else.

### The off-season archive

When no season is chosen (no `?season=` in the address, no bracket's season to
read, and no season is being played), the page does not show division cards.
The picker says **"All seasons"**. Below it, every bracket of every season is
listed, grouped by season: the season's name as a heading, newest season first
(by start date), and brackets whose season is not on record last, under
"Season not recorded". Each bracket is one row, named by its **public**
division (Competitive, Intermediate or Recreational), the name the division
cards group by, never by the stored weight tier ("cuspers", "Recreational
High"). When two brackets of one season share that division (Fall 2025 had
"Intermediate 1" and "Intermediate 2"), each of those rows also shows its
bracket title under the division, so they stay apart. A bracket with no known
division is named by its title. Brackets of a Hidden division are left out, as
the division cards leave them out.

Each row is the same row as in a division card, with one more place: the
champion. On a phone, line 1 is the division and the status, line 2 the
champion and "View bracket →". From 768 px it is one aligned line: division |
champion | status | "View bracket →". The status is "Final", "In progress",
"Upcoming", "Not finished" (an unfinished bracket of a season not being
played: no live claim) or "Old format" (made with the older tool).

**The champion shows only when the stored facts agree:** the bracket is
completed, it stores a winners-bracket champion, and that team's season row
for the bracket's season says champion and not runner-up. If anything is
missing or in conflict, or the check cannot be read, the row shows no champion
and still opens the bracket. The champion is never worked out from a seed or a
rank: in double elimination the winners-bracket champion can lose the final.
The check is one small read of the stored titles (`team_season_stats` rows
with `champion = true`).

**Bracket record incomplete (2026-12-21).** In a season that is not being
played, a bracket that was never marked completed, or a completed one whose
stored winner is missing or disagrees with the season's title, says "Bracket
record incomplete" where the champion would be, with a link to that season in
History (`/history#season-<id>`). The row is then not one button: "View
bracket" is its own button beside it. A completed bracket is judged only once
the titles are read; if that read fails, a note says the champions didn't load,
with **Try again**. No champion is ever filled in to make the row look
complete, and no data is changed.

A legacy bracket (made with the older tool) has no bracket to open: its row is
not a button and says "Results in History", a link to `/history`.

Opening a row works as in a division card: the bracket opens, its season is
read off it and written to the address. **Back** ("Back to brackets" or the
browser's) returns to the archive, not to that one season. A season picked
from the picker while on the archive also returns to the archive on Back. A
link that names a season (`?season=`), or a bracket (`?bracket=`, from a seal or
the History page), still shows that one season.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : open /playoffs
    loading --> list : brackets and divisions arrived
    loading --> empty : no divisions to show
    list --> opening : press a bracket row (adds ?bracket=<id>)
    opening --> detail : the bracket arrived
    opening --> list : nothing to draw (a typed link to a legacy bracket), or Back to brackets
    detail --> list : browser back, or Back to brackets
    list --> failed : a list request failed
    failed --> list : press Try again
    opening --> failed : the chosen bracket failed to load
    list --> list : change season (reloads the list)
```

### Arrive

Four things load at once: the list of seasons, the season whose playoffs are
active, the active season, and the divisions. The bracket list waits for a
season to be chosen, then loads.

The season is chosen for the user in this order: **`?season=` in the address**,
then **the season of the bracket in `?bracket=`**, then **the season with
playoffs active**, then **the active season**. The page waits until both answers
are back before choosing between the last two, so a cached active season cannot
win the race against a still-loading playoff season.

A link to a bracket waits for that bracket to load before choosing, so the picker
never shows one season and then changes to another under the reader. It waits for
the request to finish, not for a season to appear on it: an old bracket can
resolve with no season at all, and the page then falls back to the automatic
choice. A bracket that fails to load does the same.

However it is chosen, the season ends up in the address as `?season=<id>` (unless
the link's bracket cannot be read: see Season scoping below), so a copied link
opens the same view. A season the page worked out for itself
replaces the current history entry, adding no step to go back through; a season
**chosen from the picker** adds one, like choosing a bracket does.

The address stays in charge after that. Back and Forward change the params
without reloading the page, and the season follows them — back to the previous
season, forward to the one just left — rather than the page rewriting the
address to the season it happens to be holding. Back to an address with no
season and no bracket (the off-season archive) clears a season that was read
off a bracket or picked, so the archive shows again; a season the page chose
for itself (the season being played) stays.

> **Technical note:** `/stats` resolves the same pair the other way round —
> active season first. That is deliberate. The standings should follow the new
> season as soon as it is activated; the playoffs page should keep showing the
> bracket that is still being played.

While the brackets, the divisions, or the admin check are still loading, the
whole body of the page is replaced by a spinner reading "Loading...". The
heading and the season picker stay.

The bracket list itself is deliberately never cached: it is refetched every time
the page mounts. A bracket created or deleted elsewhere therefore appears or
disappears on the next visit rather than up to five minutes later.

**Nothing is written by arriving.** No pageview beyond the ordinary one, no
record that a bracket was looked at.

If the league has switched the Challonge fallback on, a block of embedded
Challonge brackets appears above the list whenever no bracket is selected. It has
its own heading, its own subtitle, and an "Expand All" button; each bracket is a
collapsed panel that opens into an embedded frame from `challonge.com`. It is
read-only and it comes from outside the app.

### Leave without changing anything

Nothing is recorded and nothing is kept. The realtime subscription, if one was
open, closes. Coming back re-runs the whole load.

What survives is the address: a link carrying `?bracket=<id>` opens straight to
that bracket, and `?season=<id>` opens that season. The page adds `?season=<id>`
itself, so a link to a bracket carries its season too, once the bracket has loaded.
Nothing else about the page is in the URL, not even the admin tab.

### Begin editing

There is no editing here for a player. The page has three kinds of control: the
season dropdown, the per-bracket buttons and, above an open bracket, a "Back to
brackets" button. None of them makes the page dirty, because none is a form.

An admin sees more: a Brackets/Teams tab strip, a Create Bracket button on an
empty division, a Delete button beside each bracket, and — inside a bracket — a
row of admin tools. Those are owned by
[`admin/run-the-playoffs.md`](../admin/run-the-playoffs.md).

### While editing

Changing the season reloads the bracket list for that season. The choice goes
into the address as `?season=<id>` and adds one step to go back through, so it
survives a reload and a copied link opens the same season. It also closes any
open bracket and removes `?bracket=` from the address, because that bracket
belongs to the season being left. The season is not kept in storage: the address
is its only memory.

Choosing a bracket does three things at once: it sets `?bracket=<id>`, it starts
loading that bracket, and it starts a realtime subscription to that bracket's
matches. The page scrolls to the top. While the bracket loads, it shows a spinner
reading "Loading bracket..." in place of the list. A bracket that was on screen in
the last five minutes is still in the cache and opens at once, and the app then
reads it again (see Realtime below). The drawn bracket replaces the spinner when
the data has arrived and its id matches the one asked for. If the load fails, the
list comes back with a "Loading bracket" banner above it.

A "Back to brackets" button sits above the spinner, and then above the drawn
bracket. Pressing it clears `?bracket=<id>`, shows the division list and scrolls
to the top. The admin Brackets tab has the same button above an open bracket. It
has no spinner: the list stays until the bracket arrives. The "Loading bracket"
error banner has its own "Back to brackets" button, so the new button is not drawn
while that banner shows. The page never has two.

Opening a bracket from the division list adds a step to the browser history and
marks that step as opened from the list. With the mark, "Back to brackets" goes
back one step in the history. The list shows again, `?bracket=<id>` leaves the
address, and the browser Back button has no press that changes nothing: the next
press leaves the page. Both "Back to brackets" buttons do this, the one above the
bracket and the one in the error banner. Without the mark the button swaps the
step in place instead, as a delete always does. A swap leaves the list step before
it behind, so after a delete of a bracket opened from the list, or after an admin's
new bracket, the first Back press shows no change and the next one leaves the
page. The mark is missing on a link
that opened straight on a bracket (it has no list step behind it, so Back leaves
at once), on the link an admin is sent to after making a bracket, and on a
bracket opened from a list that shows over another bracket's address (under the
"Loading bracket" banner, on the admin tab while a bracket loads, or after a
typed link to a legacy bracket with nothing to draw). Changing the season still adds a step. See
[Cancel and interrupt](#cancel-and-interrupt).

**The bracket's status is the first line of the bracket card (2026-12-19)**,
above its name and above the drawing. It follows the same rule as the list's
button:

- A completed bracket reads "Final results", in any season.
- An unfinished bracket in the season being played reads "Live" when it is in
  progress, or "Upcoming · not started" when it is pending. While the realtime
  subscription is open, the live line has a pulsing green dot and adds "·
  updates as scores come in". The live line's words are a polite live region
  (`role="status"`), as the old pill was, so a screen reader reads the line
  again when the connection drops ("Live") or comes back. "Final results" and
  "Upcoming" are not announced.
- An unfinished bracket in any other season (a neutral, historical bracket)
  gets no status line: its record may just be stale, so the page says nothing
  about play.

Before 2026-12-19 the state was a small tag after the format ("Live",
"Pending", "Completed", the same in every season), and a separate green signal
floated in the bottom-left corner while the subscription was open: a pill
reading "Live updates enabled" on a wide screen, only a dot on a phone. Both are
gone; the status line says it once, in the bracket's own header.

A score entered by an admin anywhere else arrives within a second or two: the
bracket redraws and a toast says "Bracket updated — Match scores have been
updated." One admin save writes several rows; the page collapses that burst into
a single refresh and a single toast.

### Submit

Not applicable. A player commits nothing on this page. The only writes here are
admin writes.

## Modifiers

| Modifier              | Set at arrival                                                                                                                                                                                                                                                                                                                                                                                                               | Changed while editing                                                                                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role       | A visitor and a player see the same page. An admin sees the Brackets/Teams tabs, the create/delete controls, and the bracket's admin toolbar. The page shows the loading spinner until the admin check resolves, so the controls never flash in and out.                                                                                                                                                                     | Admin granted or revoked elsewhere does not reach this page until it refetches. The controls stay as they were and the database quietly starts or stops accepting the writes behind them. |
| The record's state    | A bracket's state and its season decide its row's status: completed reads "Final"; in the season being played, in-progress reads "In progress" and pending reads "Upcoming" (both with an orange "View bracket →", matching the status line above the open bracket); "Not finished" (not orange) in any other season. There is no "Completed" badge; the status says it. A bracket not built with the current engine reads "Old format", is not a button, and links to "Results in History". Under the division's rows, once per division, a note reads "Old format brackets were made with an older tool and cannot be drawn. Their results are saved." | A bracket completing while the page is open changes the drawn bracket over realtime, but the list behind it keeps the old status until the page refetches.                                |
| The season's state    | The page prefers a season named in the address, then the open bracket's own season, then the season with playoffs active, then the active season. When the last two differ, a banner says so by name. An archived season is selectable and shows its brackets frozen.                                                                                                                                                        | Changing the season in the dropdown reloads the list and closes any open bracket, because that bracket belongs to the season being left.                                                  |
| Viewport              | The season picker sits under the heading on every screen size. On a wide screen the admin toolbar buttons are a row. On a phone they collapse into one **⋯** menu.                                                                                                                                                                                                                                                           | No effect beyond re-flowing on rotation.                                                                                                                                                  |
| Keys the page honours | Nothing is focused on arrival and there are no shortcuts. Tab reaches the season dropdown, then each bracket button in turn. With a bracket open, it reaches "Back to brackets" right after the dropdown.                                                                                                                                                                                                                    | Escape closes the season dropdown. Arrow keys move within it. Nothing else.                                                                                                               |

The season picker is **absent, not disabled**, when the league has one season or
none. A league in its first season therefore never sees it.

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                          | While editing or submitting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on this page.                                                                                                                                                                    | Closes the season dropdown if it is open. It does not close an open bracket. The "Back to brackets" button above the bracket and browser back are the ways out of one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| In-app navigation away, or switching tab within the page    | Nothing is lost, because nothing was entered. The realtime subscription closes.                                                                                                                                | The admin's Brackets/Teams choice is remembered for the browser session and restored on return. The chosen season is not remembered: a way back through the app's own link starts on the automatic choice, while the browser Back button restores the season from the address. An in-flight load is abandoned.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Browser back or forward                                     | Returns to the previous page. Nothing is recorded.                                                                                                                                                             | Back from an open bracket removes `?bracket=<id>` and returns to the list, which is the intended way out. Forward re-opens it. "Back to brackets" on a bracket opened from the page's own list goes back one history step too, so after one open and close the first Back press leaves the page, and each further open and close adds no step. Forward after that button re-opens the bracket. When the step carries no "opened from the list" mark, the button swaps the step in place instead. A delete always does, because the bracket is gone. Then Back does not open that bracket again, but a swap leaves the list step before it behind: after a delete of a bracket opened from the list, or after an admin's new bracket, the first Back press shows no change and the next press leaves the page. A link that opened straight on a bracket has one step, so Back leaves at once. A bracket opened from a list that shows over another bracket's address (under the "Loading bracket" banner, or after a typed link to a legacy bracket with nothing to draw) has no mark either: after "Back to brackets", one Back press returns to the first bracket's address. Changing the season still adds a step: Back then brings back the bracket from the earlier season. Back over a season chosen from the picker restores the previous season, and the picker follows. Scroll position is not restored on this route. |
| Reload, or the tab closed                                   | Reloads the page from scratch.                                                                                                                                                                                 | The bracket and the season are both in the address, so a reload returns to the same bracket under the same season. The "opened from the list" mark is kept in the history step, so "Back to brackets" still steps back after a reload.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Network lost mid-request                                    | The page shows its loading spinner and then the failure banners for whichever request failed.                                                                                                                  | The live line drops its "updates as scores come in" and its dot stops pulsing. The bracket keeps showing what it last had. Nothing is queued; the next refetch recovers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| The request fails or times out                              | Each failing request gets its own banner, stacked above the list: "Loading brackets" and "Loading divisions" for the list, "Loading bracket" for the chosen one. The brackets banner has a "Try again" button. | The chosen bracket failing shows a "Loading bracket" banner with both "Try again" and "Back to brackets". **"Back to brackets" is the only thing that clears `?bracket=<id>`**, so without it a reload just retries the same broken bracket forever.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| The session expires                                         | No effect. Everything on this page is public to read.                                                                                                                                                          | No effect for a player. An admin keeps seeing the admin controls and their next write fails.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| The same record changed in another tab, or by another user  | Not applicable before arriving.                                                                                                                                                                                | **This is normal here, not an edge case.** With a bracket open, a score entered by an admin arrives over realtime and the bracket redraws with a toast. The bracket _list_ has no subscription: a bracket created, renamed, or deleted elsewhere is invisible until the page is remounted.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Browser autofill or a password manager writes into the form | No effect. There are no text fields on this page.                                                                                                                                                              | No effect.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| The window loses focus                                      | No effect.                                                                                                                                                                                                     | The realtime subscription stays open in the background. Neither the bracket nor the list refetches on focus returning — both have that switched off — so returning to the tab shows whatever realtime delivered, and nothing else.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

After any interrupt the page rebuilds itself from the address and from the
automatic season choice. Apart from the bracket and the season, which the
address holds, and the admin's Brackets/Teams tab, nothing the user picked is
remembered.

## Interactions with other systems

**Permissions and roles.** Reading needs nothing at all. Every write on this page
is admin-only, and each control is hidden rather than disabled for everyone else.
See [`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** The bracket list is scoped to one season on the server. The
page takes the season from `?season=` in the address first, then from the season
of the bracket in `?bracket=`, then from the season with playoffs active, then
from the active season, and writes the one it took back to the address. The one
exception is a link whose bracket cannot be read: the stand-in season the page
uses meanwhile is not written. See
[`foundations/seasons.md`](../foundations/seasons.md).

**Validation and error display.** Nothing to validate. Failures appear as
stacked banners above the list rather than as toasts, each naming what failed.

**Unsaved changes.** None. Nothing on this page can be half-done.

**Optimistic updates and rollback.** None for a player. An admin's score save
waits for the league and is not optimistic; see
[`admin/run-the-playoffs.md`](../admin/run-the-playoffs.md).

**Realtime.** Present, and the only place outside live scoring where it is. Two
subscriptions open once a bracket is chosen: one watches that bracket's matches
and refreshes the drawing, one watches the bracket itself and announces
"That's a wrap — Final standings are in." when it finishes.
Both reconnect by themselves and refetch on reconnecting. The matches are also
read again when the connection first starts, and when a bracket is opened a
minute or more after its last read. So a score entered while the bracket was
closed appears without a reload, and with no toast. **One limit:** a bracket
opened again within a minute, with no realtime connection, can still show the
scores the app held.

**Offline.** The page cannot load and shows its failure banners. Nothing is
cached for offline use and nothing is queued.

**Toasts and notifications.** Three toasts can appear here without any action
from the user: "Bracket updated", "That's a wrap", and — for an admin —
the result of a save. Nothing about the playoffs is pushed outside the app.

**URL state.** The address keeps the season in `?season=<id>` and the open bracket in
`?bracket=<id>`. It also has `?team=<id>` when a link opened one team's path, or when the
reader chose a team in **Show another team**. The page then shows that team's path
([Reading a bracket](read-a-bracket.md#one-teams-path)). The scroll position is
lost on navigation. The admin's Brackets/Teams tab is kept for the browser tab, not in the
address. A link carries its season, so a link shared
during one season opens the same season's brackets later. A link with no
`?season=` and no bracket opens on the automatic choice.

**On a phone.** The season picker stays where it is, under the heading. The admin
toolbar inside a bracket collapses into a single **⋯** menu, so an admin on a
phone can repair, reseed, rearrange, edit, and delete a bracket as well as view
it. See
[`cross-cutting/on-a-phone.md`](../cross-cutting/on-a-phone.md).

**Accessibility.** The season dropdown has a real label. The drawn bracket is a
labelled region. The failure banners are alerts. The "Loading bracket..." spinner
is announced as a status. The bracket that then replaces it is not announced — a
screen reader user is moved to new content with no warning that it happened.

**Side effects the user can notice.** None from viewing. Opening a bracket
preloads its data into the cache, which is why a bracket that was on screen in the
last five minutes opens again instantly.

## Edge cases

- **A bracket that predates the current engine cannot be opened, and the list
  says so.** Its row reads "Old format" and is not a button; it links to the saved
  results instead ("Results in History", to `/history`). Under the division's
  rows, once per division, a note reads "Old format brackets were made with an
  older tool and cannot be drawn. Their results are saved." An admin still sees
  Delete. **A typed or bookmarked link,
  `?bracket=<id>`, to such a bracket still behaves as before:** the page shows
  "Loading bracket..." for a moment, then shows the list again, with
  `?bracket=<id>` in the address and no message. See
  [Open questions](#open-questions-and-verification).
- **The season shown and the season being played can differ**, and the page says
  so: "Showing _X_ playoffs — regular season play is on _Y_." That banner appears
  only when both seasons exist, differ, and the playoff one is selected.
- **Divisions come out strongest first** because they are ordered by division
  weight. Nothing labels them as ordered.
- **A division with no bracket still gets a card.** On the active season it
  lists that division's projected seeds and links to the standings. On any other
  season, and whenever the rankings are unavailable, it reads "No brackets yet
  for this division" and offers nothing to press.
- **A division with no teams** reads "No brackets yet for this division" even on
  the active season — there is nothing to seed.
- **With no divisions at all**, the whole list is replaced by one empty state:
  "No playoff brackets yet — Playoff brackets will appear here once they're
  created. Check back during playoff season!"
- **The Challonge block and a native bracket never appear together.** Choosing
  any bracket hides the Challonge block completely.
- **A deleted bracket still in the address** shows the bracket's own empty state
  rather than a failure: "No bracket selected — Choose a bracket from the list
  above", with the attempted id printed underneath.
- **Two seasons with playoffs active** is refused outright: the season lookup
  throws, and the page falls back to whatever it can show.

## Open questions and verification

- **A typed link to a legacy bracket still goes silently to the list.** The row
  in the list no longer offers a button for a legacy bracket: a note under the
  division's rows says why. The loader still returns null for any bracket not built with the
  current engine, so a typed or bookmarked `?bracket=<id>` for one shows
  "Loading bracket..." for a moment. Then it shows the list again at the top, with
  no message at all. This is a known leftover and is not built. It was read from
  the code and not seen in a browser.
- **Realtime here contradicts the foundations.**
  [`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md)
  says realtime exists only on live scoring. This page opens two subscriptions
  and says "updates as scores come in" on the status line of a live bracket.
  The foundation needs correcting.
- **A link opens a page at the top, and `/playoffs` does not save or restore its
  own scroll position on Back.** Returning to a long bracket list by browser back leaves the
  user wherever the browser puts them; a page like it (`/schedule`) came back at
  the top in the 2026-11-05 test.
- Not confirmed by hand: how long the "Loading..." spinner is visible in
  practice, and whether the admin check is what usually holds it.
- Not confirmed by hand: whether the Challonge embed renders at all on a phone,
  and whether its fixed 500-pixel frame is usable there.
- With no active season and no season with playoffs active, the page shows the
  [off-season archive](#the-off-season-archive). Covered by unit tests and a
  Playwright spec against fake data (`e2e/playoff-archive.spec.ts`), not yet seen
  on a phone.
- Assumption: the automatic season choice is meant to be invisible. Nothing in
  the page explains it, and the only sign is the overlap banner.

Verified against `717rec` commit `ea5c8f4`, except the wait after "View Live
Bracket", the "Back to brackets" button above an open bracket, the phone "Live
updates" dot and the history step that "Back to brackets" takes. All four
changed after that commit. None is a triaged bug. The scroll statement in Open questions changed after that
commit too; see [B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation). The season picker is described
as the code has it now: under the heading on every screen size. The season in
the address (`?season=<id>`, written by the page, set by the picker and kept on
reload) was read from the code and checked in a real browser against fake data
on 2026-11-05. The history step that "Back to brackets" takes was checked the same
way in desktop Chromium with touch emulation, not on an iPhone. The admin tab's
button, a delete, the admin's new-bracket link and the press that shows no change
after the last two were read from the code and covered by unit tests, because the
admin tab needs a sign-in.
