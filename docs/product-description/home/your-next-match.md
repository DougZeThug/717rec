# Your next match

## Summary

The next-match card is the one part of the [home page](the-home-page.md) that
belongs to the signed-in user. It answers a single question — _when do I play
next, and who against_ — and it is the only place in the app that answers it
without the user filtering the schedule themselves.

It has a second job that is not obvious from its name. When there is nothing
left to play, it turns into a **last-match** card and shows the result instead.
The user is never told the card has changed job; the heading changes and the
"vs" becomes a score.

The card is not a route. It has no address, cannot be linked to, and exists only
as a block on `/`.

## The simple case

A player signs in and opens the home page. Below the league's cards a bordered
panel appears headed **YOUR NEXT MATCH**, with a calendar icon.

Inside it: the player's own team logo on the left, the word **vs** in the
middle, the opponent's logo on the right, both names under their logos, and the
date and time on the right — "Thursday, Aug 28" above "7:00 PM". A chevron
points to the right. Under the panel, a small link reads **See full schedule**.

The whole row is a link. Tapping it opens the schedule **on the night that
match is on, scrolled to that match's card** — `/schedule?date=2026-09-03#match-<id>`.
A match with no date yet falls back to the plain `/schedule`.

If the player is allowed to score that match, a second full-width button sits
directly under the row: **Score live**, with a radio icon. That one opens the
match at [`live-scoring/start-a-live-match.md`](../live-scoring/start-a-live-match.md).

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> absent : signed out, or no approved membership
    [*] --> deciding : signed in with an approved membership
    deciding --> next_match : at least one match still to play
    deciding --> last_match : none left to play, at least one played
    deciding --> absent : the team has no matches this season
    next_match --> [*] : follow the row to the schedule
    next_match --> [*] : follow Score live to the live match
    last_match --> [*] : follow the row to the schedule
```

### Arrive

The card needs three things, in order: a signed-in user, an **approved**
membership of a team, and at least one match for that team in the active season.
Missing any one of them removes the card completely — there is no empty state,
no "you are not on a team yet", and nothing to explain the absence.

An unapproved membership counts as no membership. A player who has asked to join
a team and is waiting sees exactly what a visitor sees.

When it does appear, the card shows **every match of one league night**, not one
match (`src/utils/myMatchNight.ts`):

- If there is anything still to play, it takes the **earliest league night**
  with an unplayed match that is **not overdue**, and shows all of that team's
  matches on that night, **played and unplayed**. A team with two games on a
  Thursday gets two rows and the heading becomes **YOUR NEXT MATCHES**. Once one
  of them is final, the heading becomes **YOUR MATCHES**: the final row shows
  its score, the other still shows vs and **Score live**.
- A match is **overdue** when it has no result 16 hours after its start time
  (the same rule as Pending Scores, view `v_pending_matches`). So a 9 PM match
  is still "tonight" at 12:30 AM. An overdue match from an earlier week no
  longer becomes "next" and no longer hides tonight's matches. If one match of
  a night is overdue and another is not, the whole night still shows. A page
  left open moves a match to overdue when it passes 16 hours, with no refetch
  and no reload (`src/hooks/useOverdueClock.ts`).
- With no such night, open matches with **no date yet** show as upcoming.
- Else it falls back to the **most recent night** with a completed match, and
  shows only the **completed** matches of that night. An overdue match is never
  a row here, even when it is on that same night: it shows only as a **Score
  owed** line (below). The icon becomes a trophy and the heading becomes
  **YOUR LAST MATCH** or **YOUR LAST MATCHES**.

**Score owed.** Each overdue match that is not already a row gets one line under
the rows, above **See full schedule**: "Score owed · date vs opponent", with a
**Score** link to its live scoring screen (`/matches/<id>/live`). The line shows
only to a user who may score that match. A team whose only open match is overdue
still gets the card, with just these lines.

Grouping is by the league night (the calendar date in America/New_York), so a
late game that starts after midnight in UTC still counts as the same evening,
and a phone in another timezone groups the same way.

Each row shows (each row decides for itself whether it is completed):

| Part             | Upcoming                                   | Completed                                                                            |
| ---------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| Centre           | the word **vs**                            | the two teams' **game wins**, as `2 - 1`, the leader in green and the trailer in red |
| Under the centre | nothing                                    | a green **Win** or a red **Loss** badge                                              |
| Date and time    | the match's date and time                  | the same                                                                             |
| Below the row    | **Score live**, when the user may score it | nothing                                                                              |

Nothing is focused and nothing is recorded by the card being drawn.

### Leave without changing anything

Nothing happens. The card holds no state of its own; it is rebuilt from the
membership and the team's matches every time the home page mounts.

### Begin editing

Not applicable. There is nothing on the card to edit. Every part of it is a link.

### While editing

Not applicable. The card does refetch, though, and that is worth stating: the
team's matches are treated as **never fresh**, so they are re-fetched every time
the home page mounts and every time the user returns to the tab. A result
entered by the other team can therefore turn a "next match" row into a "last
match" card under the user with no action from them.

### Submit

Not applicable. The card writes nothing. Every action on it is a navigation.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                                                                | Changed while editing                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| The user's role      | A visitor never sees the card. A player sees it only for the team they are approved on. An admin sees the same card as a player — being an admin does not show anyone else's matches — but an admin's **Score live** button appears on every match the card shows, because an admin may score any open match. | Approval granted elsewhere does not reach an open page. The card appears the next time the membership refetches, up to five minutes later. |
| The record's state   | Whether any match is unplayed decides which of the two cards is drawn.                                                                                                                                                                                                                                        | A match completed elsewhere flips the card from next to last on the next refetch.                                                          |
| The season's state   | Only the active season is read. With no active season the card is absent, because the team has no matches.                                                                                                                                                                                                    | A season changeover empties the card for up to ten minutes before refilling it.                                                            |
| Viewport             | On a narrow screen the date and time move above the teams and a chevron sits at the right of the row. On a wide screen they sit to the right of the teams.                                                                                                                                                    | Re-flows on rotation.                                                                                                                      |
| Keys the app honours | Tab reaches each row, then **Score live** if it is there, then **See full schedule**. Enter follows the focused link.                                                                                                                                                                                         | No shortcuts.                                                                                                                              |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                            | While editing or submitting                                                                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is nothing to cancel.                                                                                                                                                                                           | No effect.                                                                                                                                                              |
| In-app navigation away, or switching tab within the page    | The card is discarded with the home page. Nothing is lost, because nothing was held.                                                                                                                                             | No effect. The card sends no requests of its own.                                                                                                                       |
| Browser back or forward                                     | Returns to a freshly built card, which may differ from the one that was left.                                                                                                                                                    | No effect.                                                                                                                                                              |
| Reload, or the tab closed                                   | The card is rebuilt from the database.                                                                                                                                                                                           | No effect.                                                                                                                                                              |
| Network lost mid-request                                    | The membership or the matches fail to load. The card's place says "Your matches could not load" with a **Try again** button, so "we could not check" no longer looks like "you have no matches". Matches already on screen stay. | No effect.                                                                                                                                                              |
| The request fails or times out                              | The read is retried once. Then the card's place says "Your matches could not load". **Try again** reloads only the part that failed. No toast.                                                                                   | No effect.                                                                                                                                                              |
| The session expires                                         | The card disappears at the next refetch, with no explanation.                                                                                                                                                                    | No effect.                                                                                                                                                              |
| The same record changed in another tab, or by another user  | No realtime. A score entered by the opponent does not reach this card until a refetch.                                                                                                                                           | Same.                                                                                                                                                                   |
| Browser autofill or a password manager writes into the form | No effect. There are no fields.                                                                                                                                                                                                  | No effect.                                                                                                                                                              |
| The window loses focus                                      | Nothing.                                                                                                                                                                                                                         | **Returning refetches the team's matches immediately**, because they are never treated as fresh. The card can change from next to last while the user is looking at it. |

After any interrupt the card is simply rebuilt. It never holds anything that can
be lost.

## Interactions with other systems

**Permissions and roles.** An approved membership is required for the card and
decides the **Score live** button, which follows the same rule the live-scoring
screen uses: the match is not completed, and the user is an admin or is approved
on one of the two teams. See
[`foundations/accounts-and-roles.md`](../foundations/accounts-and-roles.md).

**Season scoping.** Only the active season's matches are read, and the card does
not say so.

**Validation and error display.** There is nothing to validate. A failed load
puts a small "Your matches could not load" card with **Try again** where the
card would be. A failed refresh keeps the matches already shown and says nothing.
Signed out, no approved team, or no matches still shows nothing.

**Unsaved changes.** None exist.

**Optimistic updates and rollback.** None.

**Realtime.** None. The card is a read that happens to refetch often; it is not
live. See
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Offline.** The card keeps showing whatever was last fetched. After a reload it
says "Your matches could not load" with **Try again**.

**Toasts and notifications.** None. A failed load shows the error card described
above, not a toast.

**URL state.** The card itself has no address, but the row builds one: the night
in `?date=` and the match in the hash, which the schedule reads to scroll to the
card.

**On a phone.** Date and time move above the teams. A team name takes up to 112
pixels and ends in "…" past that; on a 320-pixel phone it gets less, so the
arrow stays in the card. The **Score live** button is at least 44 pixels tall
(it was 40). **See full schedule** is drawn 24 pixels tall in the blue
text colour, with a 44-pixel tap area.

**Accessibility.** The **Score live** button carries a spoken name naming both
teams. The row itself is an ordinary link whose name is read out of the logos,
scores, and dates it contains, which reads poorly. The card appearing, changing
from next to last, or vanishing is never announced. The "could not load" card is
an alert, so a screen reader reads it out.

**Side effects the user can notice.** None. The card writes nothing.

## Edge cases

- **The card cannot say "you have no matches".** A team with an empty schedule
  and a signed-out visitor produce exactly the same page.
- **An unapproved membership shows nothing.** A player waiting for approval gets
  no acknowledgement here that they have asked; that lives on
  [`my-team`](../teams/my-team.md).
- **A tie shows no badge.** A completed match where both teams have the same
  game wins draws the score in neutral colours with neither a Win nor a Loss
  badge, and nothing says why.
- **An opponent that has not been set reads "TBD"** with a placeholder logo.
- **A match with no date reads "Date TBD"** and shows no time at all.
- **A match the schedule is not showing is not chased.** The link names a night
  and a match; if the card is on the other tab, the page does not switch tabs to
  find it. The right night is still open.
- **The heading counts rows, not matches.** Two matches on one Thursday give
  "YOUR NEXT MATCHES"; one gives the singular. "YOUR MATCHES" (a night with a
  final match) has no singular form.
- **A postponed or cancelled match is meant to be filtered out and is not.** See
  [Open questions](#open-questions-and-verification).
- **The skeleton used to be skipped on a first load.** Fixed — see
  [B-53](../bug-triage.md#b-53-my-next-match-shows-no-skeleton-on-a-first-load).
  The card now shows its skeleton while the membership is being fetched, so the
  area goes skeleton, then card, rather than blank, then card.

## Open questions and verification

- **The postponed and cancelled filter cannot do anything.** The card asks for
  matches that are not postponed and not cancelled, but a match's status is never
  loaded from the database — there is no such column on a match — so the test is
  always true. If the league marks a match postponed by some other means, it will
  still be offered here as the next match to play. **May be worth treating as a
  bug rather than documenting.**
- **Resolved: the card's loading skeleton was skipped on a first load.** It was
  treated as a bug, not documented — see
  [B-53](../bug-triage.md#b-53-my-next-match-shows-no-skeleton-on-a-first-load).
  The card asked the membership for the wrong "busy" signal: the one that means
  "a join or leave request is in flight" rather than "we are still fetching your
  membership". On a first load no join or leave has happened, so the card
  believed the membership had finished and drew nothing. It now reads the fetch
  signal, and the skeleton covers the wait.
- Not confirmed by hand: what the card shows for a user with two membership rows.
  The membership read does not fail on a duplicate. It picks one row: the
  approved row first, then the oldest. The card uses that row's team.
- Not confirmed by hand: whether a screen reader makes anything useful of the
  row link's name.
- Assumption: the fallback to the last match is deliberate rather than a
  side effect, based on the heading and icon changing to match. Nothing in the
  code says why.

Verified against `717rec` commit `ea5c8f4`, and amended alongside the code for
[B-53](../bug-triage.md#b-53-my-next-match-shows-no-skeleton-on-a-first-load) (the
card now reads the membership fetch, so its skeleton is shown on a first load).
Those passages were written from the change and its tests, not from a fresh pass
over the running app.
The "Your matches could not load" card (2026-12-16) was also written from the
change and its tests, not seen in a browser.
The **Score live** button height (44 pixels, was 40) changed after that (commit `fd5d43a`). It is pinned by a test; it was not measured in a browser.
The name width, the 24-pixel link and its colour came in the Wave 4 phone polish
(2026-11-10). They were measured in headless Chromium with fake data at 320 and
390 pixels and are pinned by tests.
The league-night choice, the overdue rule and the **Score owed** line came on
2026-12-15. They were written from the change and its tests (fixed clock, league
time), not from a pass over the running app.
