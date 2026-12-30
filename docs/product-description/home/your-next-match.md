# Your next match

## Summary

The next-match card is the one part of the [home page](the-home-page.md) that
belongs to the signed-in user. It answers a single question — _when do I play
next, and who against_ — and it is the only place in the app that answers it
without the user filtering the schedule themselves.

It has a second job that is not obvious from its name. When there is nothing
left to play, it turns into a **last-match** card and shows the result instead.
The user is never told the card has changed job; the label row reads "Last
played" and each row ends in a result box instead of a **Score** button.

The card is not a route. It has no address, cannot be linked to, and exists only
as a block on `/`.

## The simple case

A player signs in and opens the home page. Below the league's cards a section
appears in the paper frame: a heavy ink rule on top, then one
label row in small mono capitals — **YOUR MATCHES**, the night, and a
**Schedule →** link. There is no box, no icon and no chevron. The night is in
full ink, in a lighter weight than the title (it was dimmed until 2026-12-19;
every home section's second label, such as "Week 7", is the same). The night reads
"Tonight · Thu 12.17" when the night is today in league time, and "Thu 12.17"
otherwise. The **Schedule** link opens that night on the schedule,
`/schedule?date=2026-12-17`.

Under the label row, each match is one ruled row printed like a fixture:

- a **time stub** on the left: the time in large poster type ("7:00") over "PM",
  with a dashed (perforated) edge on its right;
- the opponent's logo, a small "vs", and the opponent's name in poster type. The
  player's own team is not repeated on the row. Under the name, on a match
  **still to play**, one short **series line** when the two teams have met at
  least **3 times with a winner**: "You lead the series 4–2.", "They lead the
  series 3–1." (the leader's number first) or "The series is even, 3–3." A
  screen reader hears "You lead the series, 4 wins to 2 losses." It counts every
  season, regular season and playoffs; a tie has no winner and is not counted.
  One small line under the tickets says so once, only when at least one ticket
  has a series line: "Series counts decided matches only; ties are left out."
  (2026-12-20; before, each ticket said "(decided matches)" and its screen
  reader text added "Ties are not counted."). Under 3 decided meetings there is no
  line: one or two results are not a rivalry (`MIN_MATCHES`,
  `src/utils/teamDetailsUtils/rivalryUtils.ts`). A final row, a "Last played"
  night and a held finished night have no line. It comes from **one** batched
  head-to-head read for the card (`get_batch_head_to_head`, cached), started
  with the rows and never awaited by them: the rows show first and the line
  appears when the read returns; if it fails, there is simply no line. Deeper
  history (Game 3s, last meeting) stays on the team and compare pages;
- an action on the right: **Score** for an open match the player may score, a
  result box for a final match, or nothing. One action a night is orange; see
  [Which action stands out](#which-action-stands-out).

The stub and the opponent are one link. Tapping it opens the schedule **on the
night that match is on, scrolled to that match's card** —
`/schedule?date=2026-09-03#match-<id>`. A match with no date yet falls back to
the plain `/schedule`.

The **Score** button is a separate link beside the row link, so links never
nest. It opens the match at
[`live-scoring/start-a-live-match.md`](../live-scoring/start-a-live-match.md).

## Which action stands out

Since 2026-12-27 at most one action on the card is orange. The others stay as an
outline of the same size, so every match can still be scored. The rule is one pure
function, `pickTicketFocus` in `src/utils/ticketFocus.ts`. It reads the match
states that already exist. It never decides that a match is over or who may score,
and it never changes the order of the rows. **Your night** on the Schedule uses the
same rule.

| What is known                                      | What the card does                                                                                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The night is still to come                         | No orange action. The time and the opponent lead                                                                                                           |
| One match is being scored                          | Its row reads "In play" and **Resume** is orange, before the clock is looked at                                                                            |
| Two or more matches are being scored               | One sentence names the opponents and asks which one to resume, on Home and on the Schedule. Each of those rows reads "In play" with an outlined **Resume** |
| It is the night (league time), and none is in play | The first match that needs a score and is not overdue reads "Up next" with an orange **Score match**                                                       |
| A match has its games and waits for an admin       | It keeps its row and its "2–0 Awaiting confirmation" box. The next match takes the orange action                                                           |
| The live scores could not be read                  | Nothing is named "Up next". A match that the last good read showed in play keeps **Resume**. The notice has **Try again**                                  |

**No board number.** The "Court 1" that Auto Schedule saves is only a count inside
one time slot, not a board that someone assigned, so the card prints none.

**Who gives out the boards (2026-12-29).** League night has no check-in. The league
notes who is there and tells each team its board, all through the night. So one line
under the tickets (above them on a screen under 640 px tall, where the tab bar covers their end, since 2026-12-30) says "**Board:** the league tells you at Marion Court." It shows
once, not on each ticket, while at least one match of the card is still to play. It
goes when every match is final, called off or "Awaiting confirmation", and a **Score
owed** line never brings it back. **Your night** on the Schedule has the same line. The loading card keeps its
place, so nothing below moves. The [Blind Draw](../playoffs/blind-draw-signup.md) is a
separate event: its card shows the check-in time that the admin types.

**A final match opens its own games.** When a final match was scored in the app, its
result box is a link with "View games" (`/matches/<id>/live`). With no recorded
games the box is plain text. **Your night** on the Schedule does the same.

## The playoffs

Starting the playoffs makes the season inactive, so the league-night card has no
matches then. Until 2026-12-27 the slot said "Career record →" during the playoffs,
as in the off-season. Now it is **Your playoffs**, read from the bracket
(`readPlayoffRun` in `src/utils/playoffs/playoffRun.ts`):

| The bracket says                        | The card says                                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| A match with a known opponent           | The round and the opponent, with an orange **See your bracket**. "You had a bye before this match." when so |
| A match with an open slot               | The round, then "Your next opponent is not decided yet.", or "You have a bye. ..."                          |
| A loss that ends the run                | "Your playoff run is over.", and "You finished 5th." once the bracket is complete and the place is stored   |
| The finished bracket names this team    | "You won the bracket."                                                                                      |
| None of these                           | "The bracket does not show a next match for your team yet."                                                 |
| The season has no bracket               | "The bracket is not posted yet."                                                                            |
| The team is in no bracket of the season | "Your team is not in a posted bracket."                                                                     |

One loss on the winners side of a double elimination bracket does not end a run. The
bracket stores **no start time and no board**, so the card prints none and says so;
its **Schedule** link is where the slots are. A failed read shows "Your playoffs
couldn’t load." with **Try again**, never the career line.

## What shows first, moment by moment

**Decision table (2026-12-19).** What an approved member sees first on Home at
each moment of a league week. The example is a team with a 7:00 PM and an 8:30
PM match on Thursday 12.17, and next week's matches already posted for Thursday
12.24. All times are league time (America/New_York). The masthead line above
the card reads the season and week ("Fall 2026 · Week 7"), "Playoffs" in a
playoff season, or "Off-season" (`useSeasonLabel` in
`src/components/home/HeroSection.tsx`). "Score" shows only to a user who may
score the match (an approved member of either team, or an admin); it does not
depend on the date (`useCanScoreMatch`).

| Moment                                                     | Card label row                                                                                | Rows                                                                               | Under the rows                                                                                                        | Decided by                                                                               |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Several days before (Mon 12.14)                            | "Thu 12.17"                                                                                   | Both matches: time stub, opponent, **Score**                                       | nothing                                                                                                               | `pickMyMatchNight`: earliest night with an open match not overdue                        |
| League day (Thu 12.17, noon)                               | "Tonight · Thu 12.17"                                                                         | Same two rows                                                                      | nothing                                                                                                               | same; "Tonight" from `NightDay` in `MyMatchesSection.tsx`                                |
| Shortly before (Thu 6:45 PM)                               | "Tonight · Thu 12.17"                                                                         | Same two rows. There is no countdown                                               | nothing                                                                                                               | same                                                                                     |
| Between matches (Thu 8:00 PM, first one final)             | "Tonight · Thu 12.17"                                                                         | 7:00 row: result box (`W 2–1`); 8:30 row: **Score**                                | nothing                                                                                                               | same; each row decides for itself (`MyMatchRow.tsx`)                                     |
| Both finished (Thu 10:00 PM)                               | "Thu 12.17 · 1-1" (the night's record)                                                        | Both result boxes                                                                  | "Next · Thu 12.24 →"                                                                                                  | `holdFinishedNight`: held until the last start + 16 h                                    |
| Following morning (Fri 9:00 AM)                            | "Thu 12.17 · 1-1"                                                                             | Both result boxes                                                                  | "Next · Thu 12.24 →"                                                                                                  | same; the window ends Fri 12:30 PM (8:30 PM + 16 h)                                      |
| After the window (Fri 12:31 PM)                            | "Thu 12.24"                                                                                   | Next week's rows with **Score**                                                    | nothing                                                                                                               | `pickMyMatchNight` again; a page left open wakes at 12:30 (`useOverdueClock`)            |
| Following morning, one match not scored (Fri 9:00 AM)      | "Thu 12.17"                                                                                   | 7:00 row: result box; 8:30 row still **Score** (it turns overdue only at 12:30 PM) | nothing                                                                                                               | `isMatchOverdue`: no result 16 h after its start                                         |
| An older overdue match (a 12.10 match never scored)        | the current night, as above                                                                   | the current night's rows                                                           | "Score owed · Thu 12.10 vs _opponent_" with **Report final** and **Live scoring**; Pending Scores below leaves it out | `pickMyMatchNight` `overdue`; `ownScoreActionIds` in `ownScoreActions.ts`                |
| The only open match is overdue, no later night posted      | "Last played · 12.03": the last night with a final match (no night at all when none is final) | that night's final rows                                                            | the "Score owed" line                                                                                                 | `pickMyMatchNight` fallback, with `overdue`                                              |
| Season over, nothing more posted, after the results window | "Last played · 12.17"                                                                         | the last night's final rows                                                        | nothing                                                                                                               | `pickMyMatchNight` fallback (`isPrevious`); within the window it reads "Thu 12.17 · 1-1" |
| Off-season (no active season, no playoffs)                 | no card                                                                                       | none                                                                               | one line: "Career record →" to `/teams/<slug>#career`                                                                 | `MyNextMatchSection`; `isOffSeason` from `useTeamMatches`                                |
| Loading                                                    | a skeleton of the card                                                                        | none                                                                               | nothing                                                                                                               | `MyNextMatchSkeleton`                                                                    |
| The read failed (after one retry)                          | "Your matches couldn’t load." with **Try again**                                              | none (rows from an earlier load stay)                                              | nothing                                                                                                               | `SectionError` in `MyNextMatchSection`                                                   |

The held night never beats tonight: if next week's night were today, today's
rows would show. Time passing never makes a match final or scorable; it only
moves a night that is already all final to the front, or moves an unscored
match to "Score owed" at 16 hours.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> absent : signed out, or no approved membership
    [*] --> deciding : signed in with an approved membership
    deciding --> next_match : at least one match still to play
    deciding --> last_match : none left to play, at least one played
    deciding --> finished_night : the latest night is all final, within last start + 16 h
    deciding --> absent : the team has no matches this season
    next_match --> [*] : follow the row to the schedule
    next_match --> [*] : follow Score to the live match
    last_match --> [*] : follow the row to the schedule
    finished_night --> [*] : follow Next to the next night
```

### Arrive

The card needs three things, in order: a signed-in user, an **approved**
membership of a team, and at least one match for that team in the active season.
Missing any one of them removes the card completely — there is no empty state,
no "you are not on a team yet", and nothing to explain the absence. One
exception: in the off-season (no active season and no playoffs) an approved member gets
one quiet line instead, "Career record →" (see Modifiers).

An unapproved membership counts as no membership. A player who has asked to join
a team and is waiting sees exactly what a visitor sees.

When it does appear, the card shows **every match of one league night**, not one
match (`src/utils/myMatchNight.ts`):

- If there is anything still to play, it takes the **earliest league night**
  with an unplayed match that is **not overdue**, and shows all of that team's
  matches on that night, **played and unplayed**. A team with two games on a
  Thursday gets two rows. Once one of them is final, the final row shows its
  result box and the other still shows **Score**. The heading is always
  **YOUR MATCHES**.
- A match is **overdue** when it has no result 16 hours after its start time
  (the same rule as Pending Scores, view `v_pending_matches`). So a 9 PM match
  is still "tonight" at 12:30 AM. An overdue match from an earlier week no
  longer becomes "next" and no longer hides tonight's matches. Each match
  leaves the rows at its own 16 hours: at 11:00 AM on Friday the unscored 7:00
  match becomes a **Score owed** line, and the 8:30 one is "Up next" until
  12:30 PM. While somebody is still scoring the 7:00 match, that match comes
  first: the 8:30 one is not "Up next" yet. (Until 2026-12-29 the whole night stayed, so a match that was owed
  a score could still read "Up next".) A page
  left open moves a match to overdue when it passes 16 hours, with no refetch
  and no reload (`src/hooks/useOverdueClock.ts`).
- With no such night, open matches with **no date yet** show as upcoming.
- Else it falls back to the **most recent night** with a completed match, and
  shows only the **completed** matches of that night. An overdue match is never
  a row here, even when it is on that same night: it shows only as a **Score
  owed** line (below). The label row's night reads "Last played · 12.10".
- **A finished night stays for its results window** (a separate step after the
  pick above, `holdFinishedNight` in `src/utils/myMatchNight.ts`). When every
  match of the most recent night that has begun (today or earlier, league time)
  is final, that night stays on the card until its **last start + 16 hours**,
  the same line a score turns overdue at. A 7:00 and 8:30 PM Thursday stays
  until 12:30 PM Friday, in EST and in EDT alike. This holds even when next
  week's matches are already posted (before 2026-12-19 tonight's results
  vanished the moment they were). The label row reads the day and the night's
  record: "Thu 12.17 · 1-1" (wins-losses from the recorded winners; ties last,
  "1-0-1"), spoken as "night record 1 win, 1 loss". One **Next** line under the
  rows, "Next · Thu 12.24", links to the next night on the schedule. It never
  hides tonight: a night that is today in league time always wins. Time passing
  never makes a match final or scorable: only a night that is already all final
  is held, and a page left open wakes at the window's end
  (`nextMyMatchCardBoundary`).

**Score owed.** Each overdue match gets one line under the rows, with an orange left edge: "Score owed · Thu 12.10 vs opponent", a
sentence in readable mixed case at 13 pixels (mono capitals at 11 pixels until
2026-12-19), and two actions (2026-12-24). On a phone they stand under the
sentence, side by side; with room they are at the end of the line.

- **Report final**, the orange button, opens the score report form of
  [Submit a score](../scores/submit-a-score.md) for that match. A finished match
  needs a final score, not live scoring. While a match of the night is being
  scored it is an outline of the same size, so **Resume** is the only orange
  button (2026-12-28). It is orange only when it is the one thing to do: no match to
  resume, no next match to play and no second owed match. Otherwise it is an
  outline, so the card never has two orange buttons (2026-12-29).
- **Live scoring** goes to its live scoring screen (`/matches/<id>/live`). It
  reads the same when somebody already started to score the match.

After a report is sent the line reads "Sent for review · Thu 12.10 vs opponent"
and the button, now an outline, reads **Send correction**. The mark means the
report arrived. It does not mean that an admin approved it. It is still there
after a reload while the report waits for review (see
[Pending scores](../scores/pending-scores.md#edge-cases)). The line itself goes
away when the match has a result.

Until the first check of the live scores answers **for that match**, the line reads
"Checking score" and has no **Report final**: the match may already be decided. An
answer about another night's matches does not count (2026-12-29). A match that was
already checked keeps its line while the page checks again.

When the live scores cannot be checked, the card says "Live scores couldn’t be checked. A
match here may already have its score." with **Try again**. The line then reads "Not
checked" instead of "Score owed", and has no **Report final** until the check works
(2026-12-27).

The line shows only to a user who may score that match.
A team whose only open match is overdue still gets the card, with just these
lines. That card has no night in its label row, and its **Schedule** link opens
the plain `/schedule`. Pending Scores, lower on the page, then leaves that match
out for this member, because the line has the same form (see
[the home page](the-home-page.md)).

**Your night** on the Schedule prints the same lines for the same matches, so an
old match says one thing on both pages
([Your night](../schedule/the-schedule-page.md#your-night)). An overdue match is
never a row on either page (2026-12-29).

Grouping is by the league night (the calendar date in America/New_York), so a
late game that starts after midnight in UTC still counts as the same evening,
and a phone in another timezone groups the same way.

Each row shows (each row decides for itself whether it is completed):

| Part         | Upcoming                                                    | Completed                                                                                                                                                                                                       |
| ------------ | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Time stub    | the time ("7:00") over "PM"; "TBD" for a match with no date | the time over **Final**, printed at 65% strength                                                                                                                                                                |
| Opponent     | logo, "vs" and name                                         | the same, printed at 65% strength                                                                                                                                                                               |
| Right of row | a **Score** button, when the user may score it              | a result box: `W`, `L` or `T` from the recorded winner, then the **game wins** from the player's side: `W 2–1`, `L 1–2` or `T 1–1`. A win is filled with ink; a loss or a tie is an ink outline. Full strength. |

Nothing is focused and nothing is recorded by the card being drawn.

### Leave without changing anything

Nothing happens. The card holds no state of its own; it is rebuilt from the
membership and the team's matches every time the home page mounts.

### Begin editing

Not applicable. There is nothing on the card to edit. Every part of it is a link, except the **Report final** button of a **Score owed** line.

### While editing

Not applicable. The card does refetch, though, and that is worth stating: the
team's matches are treated as **never fresh**, so they are re-fetched every time
the home page mounts, every time the user returns to the tab, and every minute on
league night while the page is open (2026-12-26; an admin confirms a score on another
phone, and an open Home follows without a reload). A result
entered by the other team can therefore turn a "next match" row into a "last
match" card under the user with no action from them.

### Submit

The card itself writes nothing. Its only write is the score report behind
**Report final**, which [Submit a score](../scores/submit-a-score.md) describes.
Every other action on it is a navigation.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                                                                                                           | Changed while editing                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| The user's role      | A visitor never sees the card. A player sees it only for the team they are approved on. An admin sees the same card as a player — being an admin does not show anyone else's matches — but an admin's **Score** button appears on every open match the card shows, because an admin may score any open match.                                            | Approval granted elsewhere does not reach an open page. The card appears the next time the membership refetches, up to five minutes later. |
| The record's state   | Whether any match is unplayed decides which of the two cards is drawn.                                                                                                                                                                                                                                                                                   | A match completed elsewhere flips the card from next to last on the next refetch.                                                          |
| The season's state   | Only the active season is read. During the playoffs the slot is [Your playoffs](#the-playoffs). With no active season and no playoffs (the off-season) the card is replaced by one quiet line, "Career record →", which opens the team page at its Career section (`/teams/<slug>#career`). A team with no matches in a live season still shows nothing. | A season changeover empties the card for up to ten minutes before refilling it.                                                            |
| Viewport             | Below 768 pixels the rows stack in one column. From 768 pixels two or more rows sit side by side in two columns; a single row keeps the full width.                                                                                                                                                                                                      | Re-flows on rotation.                                                                                                                      |
| Keys the app honours | Tab reaches the label row's **Schedule** link, then each row link followed by its **Score** button if it is there, then each **Score owed** line's **Report final** button and **Live scoring** link. Enter follows the focused link or opens the form. When the form closes, the focus goes back to its button.                                         | No shortcuts.                                                                                                                              |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                            | While editing or submitting                                                                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is nothing to cancel.                                                                                                                                                                                           | No effect.                                                                                                                                                              |
| In-app navigation away, or switching tab within the page    | The card is discarded with the home page. Nothing is lost, because nothing was held.                                                                                                                                             | No effect. The card sends no requests of its own.                                                                                                                       |
| Browser back or forward                                     | Returns to a freshly built card, which may differ from the one that was left.                                                                                                                                                    | No effect.                                                                                                                                                              |
| Reload, or the tab closed                                   | The card is rebuilt from the database.                                                                                                                                                                                           | No effect.                                                                                                                                                              |
| Network lost mid-request                                    | The membership or the matches fail to load. The card's place says "Your matches couldn’t load." with a **Try again** button, so "we could not check" no longer looks like "you have no matches". Matches already on screen stay. | No effect.                                                                                                                                                              |
| The request fails or times out                              | The read is retried once. Then the card's place says "Your matches couldn’t load.". **Try again** reloads only the part that failed. No toast.                                                                                   | No effect.                                                                                                                                                              |
| The session expires                                         | The card disappears at the next refetch, with no explanation.                                                                                                                                                                    | No effect.                                                                                                                                                              |
| The same record changed in another tab, or by another user  | No realtime. A confirmed score reaches an open card at the next read: within a minute on league night.                                                                                                                           | Same.                                                                                                                                                                   |
| Browser autofill or a password manager writes into the form | No effect. There are no fields.                                                                                                                                                                                                  | No effect.                                                                                                                                                              |
| The window loses focus                                      | Nothing.                                                                                                                                                                                                                         | **Returning refetches the team's matches immediately**, because they are never treated as fresh. The card can change from next to last while the user is looking at it. |

After any interrupt the card is simply rebuilt. It never holds anything that can
be lost.

## Interactions with other systems

**Permissions and roles.** An approved membership is required for the card and
decides the **Score** button, which follows the same rule the live-scoring
screen uses: the match is not completed, and the user is an admin or is approved
on one of the two teams. See
[`foundations/accounts-and-roles.md`](../foundations/accounts-and-roles.md).

**Season scoping.** Only the active season's matches are read, and the card does
not say so.

**Validation and error display.** There is nothing to validate. A failed load
puts a small "Your matches couldn’t load." line with **Try again** where the
card would be. A failed refresh keeps the matches already shown and says nothing. A failed
check of the live scores says so, with **Try again** (see **Score owed** above).
Signed out, no approved team, or no matches still shows nothing.

**Unsaved changes.** None exist.

**Optimistic updates and rollback.** None.

**Realtime.** None. The card is a read that repeats every minute on league night; it is
not live. See
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Offline.** The card keeps showing whatever was last fetched. After a reload it
says "Your matches couldn’t load." with **Try again**.

**Toasts and notifications.** None. A failed load shows the error card described
above, not a toast.

**URL state.** The card itself has no address, but it builds two: the label
row's **Schedule** link puts the night in `?date=`, and each row link adds the
match in the hash, which the schedule reads to scroll to the card.

**On a phone.** Each row is at least 64 pixels tall: a 68-pixel time stub, a
40-pixel logo (48 from 768 pixels), then the name. A long opponent name wraps
and a long word breaks; no part of it is cut. The **Score** button is at least 44
pixels tall and 104 wide, with the same width for every label, so nothing moves
when the live scores arrive. On a phone narrower than about 380 pixels, or with
larger text, the action goes on its own line under the opponent. A final row is
shorter, so the match still to play stands clear of the tab bar (since 2026-12-30):
its result stays beside the opponent, its name is smaller below 390 pixels, and it
has no logo below 360 pixels. On a 320 × 568 phone, with a 7:00 result over the 8:30
match, **Score match** ends 48 pixels above the bar (before: 3 pixels above it, or
11 to 19 under it with long names). The label
row's **Schedule** link and both actions of each **Score owed** line are 44
pixels tall, and the two actions fit side by side on a 320-pixel phone.

**Accessibility.** The section heading is a real heading ("Your matches"). The
**Score** button carries a spoken name naming both teams: "Score match, Three
Amigos vs Baggin Rights". The row link's name is read from its text — the time,
"PM" or "Final", "vs" and the opponent; the logo is hidden from screen readers.
The result box is read as words ("Win, 2 to 1"), not as "W 2–1". Printed dates
such as "Thu 12.17" are read as a spoken day. A final row prints at 65%
strength, which keeps ink on the light paper at about 5:1. The card appearing,
changing from next to last, or vanishing is never announced. The "could not
load" card is an alert, so a screen reader reads it out.

**Side effects the user can notice.** None. The card writes nothing.

## Edge cases

- **The card cannot say "you have no matches".** A team with an empty schedule
  in a live season and a signed-out visitor produce exactly the same page. The
  off-season is told apart (2026-12-19): the services answer "no active season"
  (`fetchTeamMatchesData` returns null, `useTeamMatches` reports `isOffSeason`),
  and the slot becomes the off-season career line, or [Your playoffs](#the-playoffs)
  while a season is in its playoffs.
- **An unapproved membership shows nothing.** A player waiting for approval gets
  no acknowledgement here that they have asked; that lives on
  [`my-team`](../teams/my-team.md).
- **A tie prints as `T`.** A match marked completed with no winner shows `T`
  and its game wins, such as `T 1–1`, in an ink outline, the same look as a
  loss, and is read as "Tie, 1 to 1". The letter always comes from the
  recorded winner, not from the game wins. Game wins print only when they agree
  with the result (the winner has more, or a tie is level). A result recorded
  without game wins, with 0–0, or with counts the wrong way round prints
  `W · FINAL`, `L · FINAL` or `T · FINAL`, read as "Win, final, game score not
  recorded". The rule lives in `src/utils/matchResult.ts`.
- **An opponent that has not been set reads "TBD"** with a placeholder logo.
- **A match with no date** prints "TBD" in the time stub with nothing under
  it, and the label row's night reads "Date TBD".
- **A match the schedule is not showing is not chased.** The link names a night
  and a match; if the card is on the other tab, the page does not switch tabs to
  find it. The right night is still open.
- **The heading never changes.** It reads "YOUR MATCHES" for one row or two,
  next or last. The label row's night ("Tonight", a day, or "Last played") is
  what tells the cases apart.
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
- Not confirmed by hand: how a screen reader reads the row link's name (the
  time, "PM" or "Final", "vs" and the opponent).
- Assumption: the fallback to the last match is deliberate rather than a
  side effect, based on the label row reading "Last played" to match. Nothing
  in the code says why.

Verified against `717rec` commit `ea5c8f4`, and amended alongside the code for
[B-53](../bug-triage.md#b-53-my-next-match-shows-no-skeleton-on-a-first-load) (the
card now reads the membership fetch, so its skeleton is shown on a first load).
Those passages were written from the change and its tests, not from a fresh pass
over the running app.
The "Your matches couldn’t load." line (2026-12-16) was also written from the
change and its tests, not seen in a browser.
The **Score live** button height (44 pixels, was 40) changed after that (commit `fd5d43a`). It is pinned by a test; it was not measured in a browser.
The name width, the 24-pixel link and its colour came in the Wave 4 phone polish
(2026-11-10). They were measured in headless Chromium with fake data at 320 and
390 pixels and are pinned by tests.
The finished-night results window, the night record and the **Next** line
came on 2026-12-19. They were written from the change and its tests (fixed
clock, league time), and seen in headless Chromium at 390 pixels with fake
member data.
The two actions of the **Score owed** line and its "Sent for review" mark came on
2026-12-24. They were seen in headless Chromium at 320, 360, 390 and 1363 pixels,
light and dark, with fake member data.
The league-night choice, the overdue rule and the **Score owed** line came on
2026-12-15. They were written from the change and its tests (fixed clock, league
time), not from a pass over the running app.
The fixture rows (time stub, opponent, **Score** or result box), the paper
label row with its **Schedule** link, and the removal of the icons, the
next/last headings and "See full schedule" came on 2026-12-16. They were
written from the change and its tests, not from a pass over the running app.
