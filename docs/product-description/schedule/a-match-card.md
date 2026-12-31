# A match card

## Summary

A match card is one match drawn as a small panel: two teams, a score, and
whatever else is worth knowing about that particular meeting. It is the unit the
schedule is built from, and the same card is used in the Upcoming list and the
Completed list. What it contains depends almost entirely on **the match's own
state** — upcoming, postponed, cancelled, or completed — and only a little on who
is looking.

The card works that state out for itself from the match, with the one helper the
whole app shares (`deriveMatchStatus()` in `src/utils/matchStatus.ts`). Exactly
one of the four states is true at a time, and each has one word
(`MATCH_STATUS_LABELS`): **Final**, **Upcoming**, **Postponed**, **Canceled**.

**Postponed and cancelled cannot happen yet.** The `matches` table has no status
column and no screen can set one, so every match today is either upcoming or
completed. The card, the score queues and the live-scoring gate all handle the
two exceptional states, and will start excluding them the day the column exists.

The page the cards sit on is [`the-schedule-page.md`](the-schedule-page.md). This
document owns one card: everything it can show, every control it can offer, and
what each one does.

A card is not a link. There is no page for a single match; the only match route
in the app is the live scoring screen at `/matches/:matchId/live`.

## The simple case

An upcoming match shows two team logos with names under them, "vs" between them, and a head-to-head line: "H2H: Team Alpha leads
the series 3–1" (or "H2H: Series even, 2–2"). Under that is a countdown — "2d 6h until match" — with a thin bar that
fills as the date approaches, and a win-probability bar splitting the card
between the two teams. Both go away for everyone once live scoring has a game on
record.

A player on either team, and any admin, also sees a full-width **"Live score this
match"** button. On the day of the match everyone else — players of other teams
and signed-out visitors — sees a full-width **"Watch live"** button in the same
place. It opens the same live page, view only.

While live scoring runs, a person who may score the match sees the games won so
far in place of "vs", such as "1 – 0", with a small line under it: **"In play"**,
or **"Awaiting confirmation"** once a side has won. Everyone else still sees
"vs", because a score beside **Watch live** would read as the live one.

A completed match replaces all of that. A "Final" badge sits at the top. The score
pill shows **games won**, not points, and the winner's number and name are green.
The winner comes from the recorded result, never from the game wins. When the
game wins are missing or do not agree with the result, the pill reads "Final"
instead of a made-up "0 – 0"; the winner still gets its green name and "Won" tag.
The score prints as bare numbers on the card, with no grey pill behind them.
Under it, if the match was scored live, is a **"View match recap"** button. At the
bottom sit a comment count and a row of emoji reactions.

An admin sees a small pencil and a small bin in the bottom-right corner of every
card.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> upcoming : the match has no result
    upcoming --> postponed : an admin sets the status
    upcoming --> cancelled : an admin sets the status
    upcoming --> completed : a result is recorded
    postponed --> completed : a result is recorded
    completed --> upcoming : an admin reopens the match
    note right of completed
        A recorded result wins over
        postponed, so a match played
        late reads as Final.
    end note
    upcoming --> live_scoring : press Live score this match
    upcoming --> live_view : press Watch live (match day)
    completed --> recap : press View match recap
    recap --> completed : close the dialog
    completed --> commenting : expand the comments
    commenting --> completed : collapse the comments
```

### Arrive

A card is drawn from data the schedule already fetched, so it does not load on
its own. Three extra things are fetched around it:

- **Head to head**, for every card in a time group at once, and only when that
  group is expanded. Until it lands the card shows a small grey bar where the
  H2H line will be.
- **A prediction**, from career rankings, this season's numbers, and the same
  head-to-head figures.
- **Which completed matches were live-scored**, once for the whole list, to
  decide which cards get a recap button.

Whether the viewer may score the match is worked out at the same time, from the
admin flag and an approved membership of either team.

**Nothing is written by a card appearing.**

The score pill runs a short scale-in animation on first draw and again whenever
either match-score number changes.

### Leave without changing anything

Nothing is recorded. Expanded comments and an expanded prediction breakdown are
lost.

### Begin editing

A card has no edit mode. Its four actions each start something else: a route
change to live scoring, a dialog, an admin dialog, or a comment.

### While editing

**Live score this match** appears only when the match is still open for a score —
not completed, not postponed, not cancelled — and the viewer is an admin or has an
approved membership of one of the two teams. That first half is one question,
`isMatchOpenForScoring()`, and the live scoring screen's own permission check asks
the same one, so the button and the screen behind it cannot disagree. It navigates to `/matches/:matchId/live`. What happens
there is [`live-scoring/start-a-live-match.md`](../live-scoring/start-a-live-match.md).

The button says how far live scoring is. No game on record: **Live score this
match**. A game on record: **Resume live scoring**. A side has won two games but
no admin confirmed the result: **View games**, which opens the games.

The score pill holds the live score, so the card says it once. It is not a final
score: no side turns green, the standings do not change, and only a person who may
score the match sees it.

This holds for a match whose league night (Eastern time) is today or earlier. A
match on a later night, or with no date, that already has live games keeps "vs",
its countdown and its prediction. Its button then says **"2–0 · Awaiting
confirmation"** once a side has won. If the live check fails, the card looks as if
nobody had started the match.

**Watch live** appears in the same place for everyone who cannot score the match,
signed out or not, when all of this is true: the match is still open for a score,
its date is today, and both teams are set. "Today" is the league's day in
Eastern time (America/New_York), the same one the night band calls "Tonight", wherever the
viewer's device is. Nothing is drawn while the app is still
working out whether the viewer may score, so a scorer never sees "Watch live"
flash before "Live score this match". It navigates to the same
`/matches/:matchId/live`, which opens view only. Doug decided this on 2026-11-09:
on match night anyone can follow a match as it is scored.

**View match recap** appears only on a completed match that has live-scoring data
recorded. It opens a dialog headed "Match Recap" that fetches the whole match on
opening, shows "_Winner_ won" with the game-wins score, a per-player summary, and
an "Open full recap" link to the live scoring screen in its read-only state. A
match completed by any other route — an admin's bulk entry, an approved score
report — has no recap button at all.

**The prediction bar** can be expanded to show the factors behind it.

**Comments and reactions** appear on completed matches only. The comment row is a
button reading "3 Comments"; expanding it shows the comments and, for a signed-in
user, a box to add one. A visitor sees a prompt to sign in instead. The reaction
row shows each emoji already used with its count; pressing one adds or removes the
viewer's own reaction, and a plus button opens a picker of twenty-four emoji in
three groups. A visitor pressing an emoji gets a toast reading "Sign in required".

**Edit and Delete** are drawn only for an admin. Edit is offered on an upcoming
match only. Delete is offered on both, and on a completed match it is styled red
and labelled "Permanently delete completed match", because deleting a completed
match also reverses the statistics it produced.

### Submit

A card commits nothing itself. Every commit it can start belongs to another
document: a round to live scoring, a comment or reaction to itself, an edit or a
deletion to the admin dialogs.

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                                                                                                                                                                                                              | Changed while editing                                                                                                                                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role (visitor, player, admin)           | A visitor sees the card and no controls except the recap, the comment list and, on match day, "Watch live". A player sees the live-scoring button on their own team's upcoming matches and "Watch live" on the other matches of the day, and can comment and react. An admin sees the live-scoring button on every open match plus Edit and Delete, and never "Watch live". | Admin or membership granted or revoked elsewhere does not reach the card until the profile or the membership is re-fetched. The controls stay as they were and a write started from a stale control fails at the database. |
| The record's state                                 | Decides nearly everything: which badges appear, whether the score pill shows points or games won, whether there is a countdown and a prediction or a recap and comments.                                                                                                                                                                                                    | The card does not update when the match changes elsewhere. It re-draws only when the whole schedule is re-fetched.                                                                                                         |
| The season's state (active, archived, playoffs on) | No effect on the card. It draws whatever match it is given.                                                                                                                                                                                                                                                                                                                 | No effect.                                                                                                                                                                                                                 |
| Viewport                                           | On a wide screen cards sit up to three across inside a time group. On a narrow screen they are one column, full width.                                                                                                                                                                                                                                                      | No effect beyond re-flowing.                                                                                                                                                                                               |
| Keys the form honours                              | Tab reaches both team links, the live-scoring or recap button, the comment toggle, each reaction, and the admin buttons. Nothing is focused by default.                                                                                                                                                                                                                     | Enter or Space activates whatever is focused. Escape closes the recap dialog, the reaction picker, and the delete confirmation. There are no shortcuts.                                                                    |

The card is drawn from the light or dark theme in force at the moment, and
switching theme re-draws it with no other effect.

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                 | While editing or submitting                                                                                                                                                                                                                                          |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. A card has no Cancel.                                                                      | Closes the recap dialog, the reaction picker, or a confirmation dialog. The delete confirmation has an explicit Cancel. Escape does not abort a comment or a deletion already sent.                                                                                  |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                      | A half-typed comment is lost with no warning. A comment or reaction already sent still lands; the card that would have shown it is gone.                                                                                                                             |
| Browser back or forward                                     | Returns to the previous page.                                                                         | Same as navigating away. Coming back to the schedule gives a fresh card with the comments collapsed.                                                                                                                                                                 |
| Reload, or the tab closed                                   | The card is rebuilt from the database.                                                                | A half-typed comment is lost. A sent comment survives. Nothing tells the user which happened.                                                                                                                                                                        |
| Network lost mid-request                                    | The H2H and recap reads wait for the connection: no H2H line, no recap button. The offline bar shows. | Posting a comment fails and a red toast says "Failed to post comment". A reaction is rolled back. Nothing is queued.                                                                                                                                                 |
| The request fails or times out                              | No recap button if its read fails. A failed H2H read shows one red row with Retry above the group.    | The comment box keeps its text and the send button comes back. A failed reaction returns the count to what it was, with a toast.                                                                                                                                     |
| The session expires                                         | No effect on reading.                                                                                 | Comments and reactions begin failing. The controls stay on screen because the browser still believes it is signed in. The live-scoring button also stays and the write fails on the other screen.                                                                    |
| The same record changed in another tab, or by another user  | Not applicable before arriving.                                                                       | **Comments and reactions arrive live** — the card has its own subscriptions for both and updates under the user. **The match itself does not.** A match completed by somebody else keeps its countdown and its live-scoring button until the schedule is re-fetched. |
| Browser autofill or a password manager writes into the form | No effect.                                                                                            | The comment box is a plain unlabelled text area that no password manager targets. No effect observed in the code.                                                                                                                                                    |
| The window loses focus                                      | Nothing.                                                                                              | The comment and reaction subscriptions stay open on a desktop. A phone that suspends the tab drops them and re-syncs on return. The match data itself does not re-fetch.                                                                                             |

After any interrupt the card is rebuilt from what was saved. It never asks the
user to confirm what state the match was in.

## Interactions with other systems

**Permissions and roles.** The live-scoring rule is stated in full in
[`live-scoring/start-a-live-match.md`](../live-scoring/start-a-live-match.md);
the card mirrors it to decide what to draw. The general rules are in
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** None of its own. The card belongs to whichever list handed it
a match.

**Validation and error display.** A comment must not be empty; the send button
stays dead until something is typed. There is no other rule and no field message
anywhere on a card.

**Unsaved changes.** A half-typed comment is the only unsaved state and it is lost
without warning.

**Optimistic updates and rollback.** Reactions are optimistic: the count moves at
once and returns if the write fails. Deleting a comment is optimistic; adding one
is not — it waits, then appears.

**Realtime.** A completed card opens **two** subscriptions, one for comments and
one for reactions on that match. Both reconnect by themselves and re-sync on
reconnection. This is the only realtime in the app outside live scoring, and it
means a busy Completed tab holds two open channels per card.

**Offline.** The card keeps drawing. Comments and reactions fail and are lost.

**Toasts and notifications.** Failures produce a red toast; a visitor pressing a
reaction gets a plain one. Nothing about a card sends a notification to anyone.

**URL state.** Each card carries `#match-<id>`, so a link can name one match:
`/schedule?date=2026-09-03#match-<id>` opens that night and scrolls to that card.
Home's "my match" row is built that way. The time group that holds the named
match opens by itself, as well as the first one; before the 2026-11-09 phone
polish it stayed closed, so a match after the first start time had no card to
scroll to. The schedule opens on the night of that match. The card holds no
other state, and its live scoring address still only exists for matches opened
there.

**On a phone.** Cards are full width and one per row. The live-scoring, "Watch
live" and recap buttons are 44 pixels tall and full width, so they are the easiest things on the
card to press. The recap dialog scrolls inside itself and is capped at 85 percent
of the screen height.

**Accessibility.** Both team names are links with visible text. Every icon-only
control has a label — "Edit match", "Delete match", "Live score _A_ vs _B_", "Watch
_A_ vs _B_ live", "View match recap for _A_ vs _B_", and each reaction as its emoji followed by "reaction"
and its count. Icons are hidden from screen readers. The reaction row is a
labelled group. The winning team's name carries a **"Won"** tag as well as the
emerald colour, so the result does not rest on colour alone.

**Side effects the user can notice.** None from the card itself. Following the
live-scoring button is what leads to a write, and deleting a completed match
reverses the statistics that match produced.

## Edge cases

- **An open card reads "vs", not "0 – 0"** (2026-12-26). The match has no official
  score yet. The one exception is the live score that a person who may score the match
  sees.
- **A completed card shows game wins, not points.** "2 – 1" is games, never
  points; a game's points are only visible on the live scoring screen. Without
  usable game wins it reads "Final" twice: the badge and the score area.
- **A postponed or cancelled match keeps its badge and loses its live-scoring
  button**, but keeps its countdown and its prediction, so a cancelled match can
  still count down to a match nobody is playing.
- **The countdown disappears once the start time passes.** It is only drawn for a
  future date, so a match that is late shows nothing rather than "Starting now".
- **A completed match that was not live-scored has no recap**, and nothing on the
  card explains why some Finals offer one and others do not.
- **Both team names can read "Unknown Team"** if the match arrived without team
  details, though the schedule normally drops such matches before they reach a
  card.
- **"Upset" appears on a completed match** when the winner's pre-match probability
  was 30 percent or less. It is computed now, from today's ratings, not stored
  from the match date. It prints as a square orange tag with ink type and no
  icon, like the Weekly Recap upset pill. While a career figure that it reads
  (Power Score, SOS or win percentage) is [under review](../teams/team-details.md), the
  team's career has no part in it, and the season counts alone, here and in the recap.
- **Rivalry tags need at least three previous meetings**; below that the H2H line
  shows the record with no tag.
- **A failed head-to-head read shows one error row per time group**, above its
  cards: "We couldn't load head-to-head records." with a Retry button. The cards
  draw without their H2H line. Retry brings back the grey bars while it reads.
  A failed refresh that still has the old records shows no row. Offline, the read
  waits instead of failing: no H2H line, no error row, and the bar under the
  header says the user is offline (see
  [`errors-and-offline.md`](../cross-cutting/errors-and-offline.md#offline)).
- **An admin's Delete on a completed match is destructive and irreversible.** Its
  confirmation now says so in full: "This will permanently delete the match from
  the schedule. The standings, team records and statistics it counted towards are
  reversed with it." The second sentence was added as part of
  [B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips).
- **Comments and reactions exist only on completed matches**, so there is no way
  to talk about a match before it is played.
- **"Watch live" shows all day**, from the morning of the match, not only once
  the first round is scored. Before a scorer starts a game the live page says it
  is waiting for a scorekeeper.
- **"Watch live" goes by the league's clock (Eastern).** A viewer in another
  time zone sees it on the league night too, even where their device has already
  moved to the next day (Doug, 2026-12). A device whose clock itself is wrong
  still sees it on the wrong day.
- **A match finished elsewhere keeps "Watch live"** until the schedule is
  re-fetched, as it keeps "Live score this match". The live page then shows the
  finished match.

## Open questions and verification

- **Comments and reactions have realtime subscriptions.** This contradicts
  "realtime exists only on live scoring" in
  [`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).
  The foundation needs correcting; the behaviour itself looks deliberate.
- **A Completed tab with many cards opens two realtime channels per card.** No
  limit, no pooling, and no lazy start were found. Whether this is a problem
  depends on how many completed matches a season has. Worth measuring rather
  than assuming.
- Resolved: **the winner used to be shown by colour alone**, with nothing else on
  the card marking which team won. Fixed — see
  [B-29](../bug-triage.md#b-29-results-are-distinguished-by-colour-alone-in-two-places).
  A small "Won" tag now sits beside the winning team's name.
- Not confirmed by hand: whether the score-pill animation plays on every scroll
  into view or only once, since it is triggered by the score values being defined
  rather than by them changing.
- Not confirmed by hand: what the recap dialog shows for a live-scored match whose
  rounds were later corrected by an admin.
- Not confirmed by hand: how long the head-to-head skeleton is visible when a time
  group is expanded for the first time.
- Assumption: hiding the live-scoring button on a postponed match is deliberate,
  and a postponed match that is played anyway must be scored by an admin.
- Resolved: **the live buttons' blue text was 4.48:1 on its pale tint in the
  light theme**, just under the 4.5:1 that text needs (axe, 2026-11-09, fake
  data). Both buttons now use the text-only shade described in
  [`cross-cutting/accessibility.md`](../cross-cutting/accessibility.md): 5.4:1 in
  light and 7.1:1 in dark.

Verified against `717rec` commit `ea5c8f4`, except the button height under "On a phone" (44 pixels, was 40), which changed after that commit (`fd5d43a`). It is pinned by a test; it was not measured in a browser.
"Watch live", the linked match's time group opening by itself, the 12-pixel
labels (prediction numbers, High/Medium/Low, "Won", the rivalry tag) and the
darker light-theme prediction orange came in the Wave 2 phone polish
(2026-11-09). They were measured in headless Chromium with fake data at 320, 390
and 1280 pixels, with the browser clock set to a match day, and are pinned by
tests. The rivalry tag was not in the fake data; it changed by class only.
