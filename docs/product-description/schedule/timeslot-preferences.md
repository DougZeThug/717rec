# Timeslot preferences

## Summary

A timeslot is a named half-hour slot a match can be scheduled into — "7:00 PM",
"8:30 PM" — and each league night every playing team is put in one of them, or
marked BYE. The glossary calls the stored record a _timeslot preference_, a team's
statement that it can play a given slot.

**In the app as built, no team can state a preference.** There is no control
anywhere for a player to say which slots their team can play. What is stored is an
**assignment** made by an admin, and the only player-facing surface is a read-only
view of it: the **Timeslots** tab on [`the-schedule-page.md`](the-schedule-page.md).
This document owns that tab. The admin side is
[`admin/manage-timeslots.md`](../admin/manage-timeslots.md), and how the
assignments feed the auto-scheduler is
[`admin/build-the-schedule.md`](../admin/build-the-schedule.md).

The gap between the word and the product matters and is stated plainly in
[Open questions](#open-questions-and-verification).

## The simple case

A player opens `/schedule` and lands on the **Timeslots** tab — which is where the
page starts when the chosen date has no upcoming matches. The tab shows one card
per timeslot for **the selected date**, earliest first.

Each card has a dark navy header with the time and a count: "7:00 PM · 6 teams".
Only the first card is open. Opening one shows a box per team, side by side: the
team logo, the team name, and, for a team playing twice that night, a yellow "Double
Header (7:00 PM & 8:30 PM)" badge. The whole box opens the team's page.

**The teams stand in order of name, and the tab never shows who plays who** (Doug,
2026-12-22). Timeslots are posted before the match-ups are set, so two boxes beside
each other are not a match. On today or a later night with timeslots and no matches
yet, one line above the cards says "Match-ups are posted later." It goes away when
the night has its matches. It does not show on a playoff night or on a night of an
old season.

Teams not playing that week are last, in an orange card headed "BYE WEEK". On a
wide screen each box there reads "Not playing this week".

If nothing is assigned for the chosen date **and no match is scheduled on it
either**, the tab says "Nothing scheduled for {day}" and offers up to two ways
out: "See results from {last night played}", which switches to Completed, and
"Go to {next league night}". Both count today: the last night played can be
today, and the next league night is tonight when tonight's matches have not been
played yet. A night with posted timeslots and no matches yet counts as well,
because timeslots are posted before the match-ups are set. Once a night has
matches, they decide it: a night whose every remaining match is postponed or
canceled is not counted — it is not a night still to play. When there are no more
nights scheduled it says so instead. If there are matches on the date but no
timeslot assignments, the older one-line "No timeslots scheduled for this date."
still shows.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : the Timeslots tab is shown for a date
    loading --> empty : no team is assigned to this date
    loading --> listing : timeslots arrive
    listing --> listing : expand or collapse a timeslot card
    listing --> listing : the minute poll returns changed data (open cards stay open)
    listing --> loading : pick another date
    empty --> loading : pick another date
    listing --> [*] : follow a team link
```

### Arrive

The tab asks for every timeslot row whose date matches the selected date, with
each team's name and logo joined. While it waits it shows a spinner reading
"Loading timeslots…". Previous data is kept on screen while a later fetch runs, so
the tab does not blank when the date changes back to one already seen.

Two filters are applied before anything is drawn:

- **Only the first slot of a back-to-back pair is shown.** Assigning a team to
  7:00 PM also stores 7:30 PM as the second half of the pair; the second half is
  filtered out here, so the tab shows one row per team per pair.
- **A team playing a double header appears only in its earlier slot**, with the
  badge naming both times, rather than once in each card. A start time with no other
  team then has no card at all, for example the later time of the reader's own team
  with **My team** on (2026-12-22; it was a card with "0 teams").

Slots are then sorted by their label and BYE is forced last. Inside a slot the
teams are sorted by name.

**The first card is open and the rest are closed.** The card the reader opened last
on that night is in the address, so Back opens it too.

**Nothing is written by arriving.**

### Leave without changing anything

Only the card opened last is remembered, in the address (`slot`). Coming back to the
tab gives the first card open, and that one.

### Begin editing

There is nothing to edit here. A player cannot add, change, or remove a timeslot
from any screen in the app.

### While editing

The only control is a card header, which opens or closes that timeslot.

Behind it, the tab **re-fetches every sixty seconds**. The poll stops while the
browser tab is hidden or the device reports itself offline, and resumes on return.
A failed fetch is retried twice, waiting longer each time, up to ten seconds.

When a poll brings back changed data, **the open cards stay open**. A slot that is
new starts closed. Only when none of the open cards is left does the first one open
again.

Going to another night with the schedule's arrows or **Change date** replaces the
whole tab with that night's assignments. Until they arrive the tab shows a loading
state, not the teams of the night before (since 2026-12-22).

### Submit

Not applicable. This tab commits nothing. Every write to a timeslot happens on an
admin screen.

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                                                                                                                                                            | Changed while editing                                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| The user's role (visitor, player, admin)           | No effect on this tab. A visitor, a player, and an admin see exactly the same read-only list, with no marker for the viewer's own team. An admin changes assignments in the admin dashboard's Timeslots tab, which is not linked from here.                                                                               | No effect.                                                                                                   |
| The record's state                                 | An assignment is either a real timeslot or BYE. BYE rows are orange, sorted last, and carry the words "Not playing this week". A back-to-back second slot and a double header's later slot exist but are never drawn.                                                                                                     | An assignment changed by an admin arrives within a minute, because this is the one polled query on the page. |
| The season's state (active, archived, playoffs on) | No effect on the teams and times. Timeslot rows carry a date and a team and **no season**, so the tab shows whatever is stored for that date regardless of which season is active. It does decide whether "Match-ups are posted later." can show: in a season and between seasons it can, on a playoff night it does not. | No effect.                                                                                                   |
| Viewport                                           | From 768 pixels up the teams stand in two columns, from 1024 pixels in three, each a box with the logo, the name, and its badge that opens the team page. On a narrow screen they are a two-column grid of small tiles, each a tap target that opens the team page.                                                       | No effect beyond re-flowing.                                                                                 |
| Keys the form honours                              | Tab reaches each card header and each team link. Nothing is focused on arrival.                                                                                                                                                                                                                                           | Enter or Space opens and closes a card. There are no shortcuts.                                              |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                        | While editing or submitting                                                                                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is no Cancel on this tab.                                                                                                                   | No effect. There is nothing in progress to abort.                                                                                                               |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                                             | Which cards were open is lost, except the one opened last. Switching to Upcoming and back gives the first card and that one open again.                         |
| Browser back or forward                                     | Returns to the previous page. Nothing is recorded.                                                                                                           | Back opens the first card and the card opened last on that night.                                                                                               |
| Reload, or the tab closed                                   | Re-fetches from scratch.                                                                                                                                     | The open cards are lost, except the one opened last, which is in the address.                                                                                   |
| Network lost mid-request                                    | The tab shows the spinner, then keeps whatever it had.                                                                                                       | The poll pauses while the browser reports itself offline. The last fetched list stays on screen with nothing to say it is old.                                  |
| The request fails or times out                              | The fetch is retried twice with a growing wait. If all three fail, a card says "We couldn't load the timeslots for this night." with a **Try again** button. | Same. A failed poll leaves the previous list on screen and says nothing.                                                                                        |
| The session expires                                         | No effect. These rows are public.                                                                                                                            | No effect.                                                                                                                                                      |
| The same record changed in another tab, or by another user  | Not applicable before arriving.                                                                                                                              | **Arrives within a minute** through the poll, with no announcement. The open cards stay open. On a league night the match list updates by itself too.           |
| Browser autofill or a password manager writes into the form | No effect. There is no form.                                                                                                                                 | No effect.                                                                                                                                                      |
| The window loses focus                                      | Nothing.                                                                                                                                                     | **The poll stops** while the tab is hidden and resumes when it comes back, so returning to a tab left open for an hour re-fetches once rather than sixty times. |

After any interrupt the tab is rebuilt from the database. Nothing was held that
could be lost beyond which cards were open and the night: a reload or Back brings
the night and the card opened last back from the address, and the Schedule link does
not.

## Interactions with other systems

**Permissions and roles.** Reading is open to everyone. Writing is admin-only and
happens elsewhere, in the admin dashboard's Timeslots section. `/admin` is
guarded: it sends a signed-out visitor to `/auth` and a signed-in non-admin to
the home page with an "Access Denied" toast. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** None. A timeslot row has a date and a team and nothing else, so
assignments are not attached to a season and do not disappear when a season is
archived.

**Validation and error display.** Nothing on this tab is validated. When a
night's timeslots do not load, after the retries, a card says "We couldn't load
the timeslots for this night." with **Try again**.

**Unsaved changes.** None. Nothing is editable.

**Optimistic updates and rollback.** None on this tab.

**Realtime.** None. The minute poll is not realtime and does not use a
subscription; see
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Offline.** The last fetched list stays readable and the poll stops. A night not
read before stays loading until the network is back, and then it loads. Nothing can
be written from here in any case.

**Toasts and notifications.** This tab raises none.

**URL state.** The night is in the address (`?date=`), because this tab reads the
same selected night as the rest of the schedule page, so a link opens that night.
The card opened last is there too (`slot=`). The tab itself, which the page picks for
the night, and the other open cards are not in the address, so a link cannot open
this tab on purpose.

**On a phone.** The teams are a two-column grid of tiles with the logo above the
name. Card headers keep a 44-pixel touch height. The double-header badge shrinks to
"DH 7:00 PM/8:30 PM".

**Accessibility.** Card headers are real buttons and report expanded or collapsed.
Each team is one link, named by the team, and it fills the box, so the focus ring
goes round the box. A team with no name is not a link. The BYE cards are
distinguished by an orange background and a calendar icon as well as the words "BYE
WEEK", so the meaning does not rest on colour. The minute poll changes content with
no announcement.

**Side effects the user can notice.** None from this tab. The assignments it shows
are what the auto-scheduler reads when an admin builds a schedule, so a wrong
assignment turns into a wrong match date later.

## Edge cases

- **The division badge never appears.** Every row is built with an empty division,
  so the badge that the phone tiles have a place for is always absent. The boxes on a
  wide screen have no place for it any more (2026-12-22). See [Open
  questions](#open-questions-and-verification).
- **Assigning one slot stores two.** A batch assignment writes the chosen slot and
  the next half-hour as a back-to-back pair. Only the first is shown here, so the
  tab under-reports what is stored.
- **"9:30 PM" cannot be assigned in a batch.** It is the only slot in the picker
  that is not the first half of a pair, so the assignment is refused and the admin
  sees a generic failure.
- **Timeslots are not attached to a season**, so an old season's assignments for a
  date still show if that date is chosen.
- **Two rows for the same team on the same date are possible**, and are what a
  double header is. Nothing prevents a third.
- **A team hidden or opted out of the season still shows here** if it has an
  assignment, because the row's team name comes from the assignment's own join
  rather than from the filtered public teams list.
- **Slots sort by their text label**, so a label that is not in the "H:MM AM/PM"
  shape sorts somewhere arbitrary rather than being rejected.
- **A BYE card always sorts last**, even before a 9:30 PM slot.
- **Nothing marks the viewer's own team.** A player has to read every card to find
  out when they play.

## Open questions and verification

- **There is no way for a team to state a preference.** The glossary defines a
  timeslot preference as a team's statement about what it can play, and no screen
  in the app collects one. Either the product is missing the feature or the word
  is wrong. This needs a decision from the league rather than a change to this
  document.
- **The division badge is dead code on the phone tiles.** The two queries behind it never
  ask for the division and the shared transformer sets it to nothing with a comment
  saying it will be filled in "if needed". **May be worth treating as a bug rather
  than documenting.**
- Resolved: **the open cards no longer reset when the polled data changes.** A card
  stays open while its slot is still there.
- Resolved: **a failed fetch is no longer indistinguishable from an empty date.**
  After three failed attempts the tab says "We couldn't load the timeslots for
  this night." and offers Try again.
- Not confirmed by hand: whether the minute poll is visible as a flicker, or
  whether the list changes silently.
- Not confirmed by hand: whether the league actually uses back-to-back pairs and
  double headers, or whether those rows exist only from earlier seasons.
- Not confirmed by hand: what the tab shows for a date in an archived season.
- Assumption: the second half of a back-to-back pair is hidden deliberately, to
  keep one row per team, rather than by accident.

Verified against `717rec` commit `ea5c8f4`, except the "Nothing scheduled for
{day}" card and the two ways out it offers, added after that commit alongside UX
audit item SC-01, and except the boxes side by side, the order by name, the line
"Match-ups are posted later." and the open cards that stay open (checked against the
code on 2026-12-22). Those passages were written from the change and its tests
rather than a fresh pass over the running app.
