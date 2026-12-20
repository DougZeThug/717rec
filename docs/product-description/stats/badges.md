# Badges

## Summary

A badge is an award a team earns. Badges are small round icons that sit beside a
team's name in the standings and on its page, and they are the app's only
recognition of anything other than a number.

There are **twenty** badge types in three families: nine for playoff placings,
nine for patterns of results, and two for streaks. Every one except a single
hand-granted badge is computed rather than awarded by a person. Most are also
**revoked** automatically when the pattern that earned them stops being true.

The ten revocable badges are season-scoped and are switched off when their
season is closed. The nine placing badges are permanent and survive it. Nothing
anywhere in the app lists the badges a team could earn, or how; the only
explanation is the sentence on each badge's tooltip.

## The simple case

A player looks at the standings. Beside their team's name are two small round
icons: an orange flame and a green target. Hovering the flame on a desktop shows
"Hot Streak — Currently on a winning streak of 4+ matches". On a phone, tapping
it opens a panel with the same words.

Their team's page has an "Achievements" section showing the same badges larger,
up to twelve of them. A team with none reads "No titles or badges yet." (before
2026-12-20: "No achievements yet — Keep competing to earn badges and
trophies!").

The team then loses a match. The next time the standings load, the flame is gone.
Nothing announces it.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> none : team has no badges
    none --> earned : a match completes and the criteria are met
    earned --> none : a later match breaks the criteria (revoked)
    earned --> earned : the criteria still hold, metadata refreshed
    earned --> wiped : the season is closed (revocable badges only)
    earned --> earned : placing badges are permanent and survive the close
```

### Arrive

Badges load with whatever page shows them. The standings fetch every team's
badges in one request and hand them down, so a table of thirty teams makes one
badge request rather than thirty. A team page fetches only its own. Either way
they are cached for five minutes.

While a team page's badges load, three grey circles stand in for them. In the
standings there is no placeholder — the badges simply appear.

**Nothing is written by looking at a badge.**

### Leave without changing anything

Nothing is recorded. Which badge was tapped is not remembered.

### Begin editing

Nobody edits a badge. There is no control anywhere in the product that grants,
removes, or hides one — not even for an admin. Badges appear and disappear as a
consequence of results.

The one exception is **Cool Fun Team**, which exists only because somebody wrote
it into the database by hand.

### While editing

Badges are computed the moment a match result is written, **whichever way it was
entered** — scored live, reported as a score, or approved from a submitted
report. All three paths call one shared routine in the database, which runs
eighteen checks: the same nine for each of the two teams. Every one of them
recomputes from that team's whole season history, so none depends on which match
triggered it.

The same routine runs when a result is **taken away** — a match reopened, or
marked a tie — so a badge that a voided win earned is removed. A match
**deleted** by an admin — from `/admin` → **Scores**, or with **Delete** on a
match card on the Schedule page; both call the same database function — re-runs
the same nine checks for both teams too, so a badge the deleted match earned
goes, and one it broke can come back. The delete runs them itself, after the match row is gone, because the
shared routine needs that row. This needs migration `20261211120000`, once it
is hand-applied (`docs/OPERATIONS.md` §6k); until then a delete leaves every
badge as it was until each team plays again.

They run **inside the same transaction as the result**, on the server. Nothing
depends on a browser staying open, and a check that fails cannot undo the result
or stop the other checks.

Placing badges are different: they are written when the **season is closed**,
from the final placements of each bracket.

### Submit

Not applicable. No user action commits a badge.

## The twenty badges

### Playoff placings — nine badges, permanent

| Badge                                                     | Awarded for                              |
| --------------------------------------------------------- | ---------------------------------------- |
| Recreational / Intermediate / Competitive **Champion**    | Winning that division's playoff bracket. |
| Recreational / Intermediate / Competitive **Runner-Up**   | Second place in that division.           |
| Recreational / Intermediate / Competitive **Third Place** | Third place in that division.            |

All nine are written when a season is closed. The close works out each bracket's
final placements, and writes a badge for first, second and third from them.

**Third place depends on the bracket's shape.** It is the loser of the last
losers-bracket match, so only a double-elimination bracket produces one. A
single-elimination bracket ranks nobody third — two teams lose in the
semi-finals and it does not separate them — and no third-place badge is awarded
there.

The nine placing badges are **permanent**: closing a later season does not
switch them off.

An Intermediate champion or runner-up whose stored division name mentions "high"
or "low" is renamed and recoloured — "Intermediate High Champion" in cyan,
"Intermediate Low Champion" in the standard orange.

### Patterns of results — nine badges, revocable

| Badge                    | Awarded for                                                                                                                   | Revoked when                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **King Slayer**          | Beating a team from a tougher division whose career power score — the one the career table shows — is 25 or more above yours. | No win this season qualifies any more — including when the win that earned it is voided. |
| **Clutch Performer**     | Winning five or more matches 2–1 this season.                                                                                 | The count drops below five.                                                              |
| **Consistent Performer** | Beating five or more different teams in your own division this season.                                                        | The count drops below five.                                                              |
| **Ice Cold**             | Your last three completed matches this season are all 2–1 wins.                                                               | The next match is anything else.                                                         |
| **Broom Crew**           | Your last three completed matches this season are all 2–0 wins.                                                               | The next match is anything else.                                                         |
| **Gatekeeper**           | Winning three or more matches this season against teams with a higher power score than yours.                                 | The count drops below three.                                                             |
| **Chaos Agent**          | Your last six matches this season alternate win, loss, win, loss exactly.                                                     | The run is broken.                                                                       |
| **Bully**                | Winning four or more matches this season against teams whose division weight is more than 0.20 below yours.                   | The count drops below four.                                                              |
| **Cool Fun Team**        | Nothing. It is granted by hand and never revoked.                                                                             | Never. It also survives a season being archived.                                         |

**A badge that went off can come back in the same season.** A revoked badge is
switched off, not deleted. When the team qualifies again, its next check
switches the badge back on, with the new details and today's date, so it sorts
as newly awarded. For **Broom Crew, Bully, Chaos Agent, Gatekeeper and Ice
Cold** this needs migration `20261211120100`, once it is hand-applied
(`docs/OPERATIONS.md` §6k). Until then, once one of these five goes off it
stays off for the rest of the season, with no message.

### Streaks — two badges, revocable

| Badge           | Awarded for                           | Revoked when                                      |
| --------------- | ------------------------------------- | ------------------------------------------------- |
| **Hot Streak**  | A current run of four or more wins.   | The run ends, or a Cold Streak is earned instead. |
| **Cold Streak** | A current run of four or more losses. | The run ends, or a Hot Streak is earned instead.  |

A team can never hold both. Every badge check for a team runs on every result,
for **both** teams, so a badge can appear on the losing team as easily as the
winning one.

## Where a badge appears

| Place                             | How many                      |
| --------------------------------- | ----------------------------- |
| A standings row, desktop          | Up to 4, then a "+N" chip     |
| A standings card, phone, detailed | Up to 3, then "+N"            |
| A standings card, phone, compact  | 1, then "+N"                  |
| A team's page, "Achievements"     | Up to 12, with an empty state |

They are always ordered the same way: **championships first, then newest
season first**, by the start date of the badge's season (a badge with no season
goes by the date it was awarded). Re-awarding an old title moves its award date,
not its season, so it stays in its season's place. The "+N" chip is not pressable and there is no way to see the
badges it hides except on the team's own page.

Hovering a badge on a desktop shows its name and description in a tooltip.
Tapping one on a phone opens a dialog with the same words and a larger icon.
A placing badge's dialog also offers **View Fall 2026 bracket** (it names the
badge's season) when the bracket the team played in that season can be drawn (not for a legacy bracket); see
[a team's page](../teams/team-details.md).
Streak badges pulse slowly; championship badges glow on hover.

For a placing badge the title names the division and the placing, for example
"Competitive Champion", and the line under it (tooltip and dialog) names the
**season alone**, for example "Summer 2 2025", so the title is not said twice
(2026-12-20; before, the line read "Summer 2 2025 Competitive Champion"). When
the division saved on the badge is finer than the badge's type (for example
"Intermediate High" on an Intermediate title), the title names the saved
division: "Intermediate High Champion". The season is the **name of the
badge's season** (read with the badge), else the season name saved on the
badge, else the **year the badge was awarded**. The large seal prints the same season on its ring, and the seal's
spoken name adds it, so two titles of one kind never read the same when they
have a season. Before 2026-12-19 a badge with no saved season name showed only
the award year: two of Cuzzo's Clinic's Competitive titles both read "2025".

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                                                                                                                 | Changed while editing                                                                                                                        |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role      | No effect. A visitor, a player, and an admin see identical badges. No role can grant, revoke, or hide one from inside the app.                                                                                                                                                                                                                                 | No effect.                                                                                                                                   |
| The record's state   | Only completed matches count. A pending score submission earns nothing until it is approved — approving it now runs the checks. Reopening a match, marking one a tie, or deleting one re-runs them for both teams (a delete: once migration `20261211120000` is hand-applied).                                                                                 | A result completed elsewhere changes badges on the next refetch, up to five minutes later.                                                   |
| The season's state   | Every revocable badge except Hot and Cold Streak is scoped to the active season and counts only that season's matches; the two streaks read the team's latest results from any season. Closing a season switches off **that season's** revocable badges and writes its placing badges. Other seasons are untouched, and placing badges are never switched off. | A season activated elsewhere leaves a team's badges apparently intact until the close of the old one runs, which is a separate admin action. |
| Viewport             | Badges are 24px on a desktop and 32px on a phone at the smallest size, and up to 48px on a phone in the largest. A desktop gets a hover tooltip; a phone gets a tap dialog.                                                                                                                                                                                    | No effect.                                                                                                                                   |
| Keys the app honours | **None.** A badge is a `<div>`, not a button or a link. It is not in the tab order and cannot be opened from a keyboard.                                                                                                                                                                                                                                       | None.                                                                                                                                        |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                              | While editing or submitting                                                                                                                                          |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. Badges have no controls.                                                                                                                | Escape closes a badge dialog on a phone. There is nothing else to cancel.                                                                                            |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                                   | Nothing is lost. The badge checks run on the server inside the result's own transaction, so navigating away cannot interrupt them.                                   |
| Browser back or forward                                     | No effect.                                                                                                                                         | Same as navigating away.                                                                                                                                             |
| Reload, or the tab closed                                   | Refetches badges.                                                                                                                                  | Same: the badges are already written, or the result was not saved either.                                                                                            |
| Network lost mid-request                                    | Badges do not load. The team page shows its grey circles; the standings show no badges at all, which is indistinguishable from a team having none. | The result and its badges are written together or not at all.                                                                                                        |
| The request fails or times out                              | As above.                                                                                                                                          | As above. A single badge check that fails is recorded in the routine's return value and does not disturb the result or the other checks; the scorer sees no message. |
| The session expires                                         | No effect. Badges are public to read.                                                                                                              | The write is refused, so no result and no badges.                                                                                                                    |
| The same record changed in another tab, or by another user  | Not applicable before arriving.                                                                                                                    | No realtime. A badge earned by somebody else's result appears on the next refetch with no announcement.                                                              |
| Browser autofill or a password manager writes into the form | No effect.                                                                                                                                         | No effect.                                                                                                                                                           |
| The window loses focus                                      | No effect.                                                                                                                                         | No effect. The checks are not running in the browser.                                                                                                                |

## Interactions with other systems

**Permissions and roles.** Reading is public. Writing is done by server functions
that run with elevated rights, as part of saving the result — so completing a
match writes badges for both teams. No client can call the badge routine
directly. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** Every revocable badge except Hot and Cold Streak counts only
the active season's matches. The streak check reads the team's last completed
matches whatever their season. Each run switches off the team's streak badges of
every season, then awards one if the run is long enough. When no season is active, six checks (King
Slayer, Ice Cold, Broom Crew, Gatekeeper, Chaos Agent, Bully) give up at once;
Clutch Performer and Consistent Performer find no match and change nothing; the
streak check still runs and can write a streak badge with no season. Placing
badges are stamped with the season they were won in. See
[`foundations/seasons.md`](../foundations/seasons.md).

**Validation and error display.** Nothing to validate. A badge check that fails
is reported in the routine's return value and never shown to the user.

**Unsaved changes.** Not applicable.

**Optimistic updates and rollback.** None. A badge appears only after the server
has written it and the page has refetched.

**Realtime.** None.

**Offline.** Badges do not load, and a team with no badges looks the same as a
team whose badges failed to load.

**Toasts and notifications.** **None at all.** Earning a badge produces no toast,
no notification, and no highlight. A team can win a championship badge and never
find out unless somebody opens the page.

**URL state.** None. A badge cannot be linked to.

**On a phone.** Badges are larger and are tapped rather than hovered. In compact
standings only one is shown, so a team with a championship and a streak shows
the championship and "+1". See
[`cross-cutting/on-a-phone.md`](../cross-cutting/on-a-phone.md).

**Accessibility.** Badges are the worst-served controls in the app. They are
plain elements with no role, no label, no tab stop, and no keyboard activation,
so their meaning is available only by hovering a mouse or tapping a touchscreen.
A screen reader user gets an icon and nothing else.

**Side effects the user can notice.** Completing a match runs the badge checks
inside the same database transaction as the result, which is part of why
finalising a match is not instant. It is one request rather than the fifteen it
used to be.

## Edge cases

- **A championship badge with no season can show the wrong year.** Only a
  badge with no linked season and no saved season name falls back to the year
  the badge was written, which is the day the season was archived. A season
  called "Fall 2025" archived in January would read "2026".
- **Ice Cold and Broom Crew look at the last three matches by the order the rows
  were created**, not by match date. A batch of results entered out of order can
  award or withhold either badge wrongly.
- **Gatekeeper compares against opponents' power scores as they are today**, not
  as they were on the day of the match, and it is only re-checked when that team
  plays again. A badge can therefore be stale in both directions.
- **King Slayer is decided by a career power score computed in the database.**
  It is the same number the career table shows: the two calculations are held to
  each other by a shared set of test fixtures. See
  [`power-score.md`](power-score.md).
- **Bully compares division weights**, so it depends on the league's current
  weights rather than the divisions at the time.
- **Losing a match can earn a badge.** Every check runs for both teams, so a
  loser can pick up Cold Streak or Chaos Agent from the same result.
- **No third place in a single-elimination bracket.** Third place is the loser of
  the last losers-bracket match, so a single-elimination bracket produces none.
  Both semi-final losers finish level and neither gets the badge.
- **The "+N" chip cannot be opened.** On a phone in compact view, a team with
  five badges shows one and "+4".
- **A team page shows a friendly empty state; a standings row shows nothing.**
  The same team looks badge-less in two different ways.

## Open questions and verification

- **Fixed:** live-scored matches awarded no badges. All three result paths now
  call one shared routine in the database. See
  [B-32](../bug-triage.md#b-32-live-scored-matches-award-no-badges).
- **Fixed:** badge processing no longer depends on a browser staying open, and
  there is no failed-operation queue to retry — the checks run in the same
  transaction as the result.
- **Fixed:** Runner-Up and Third Place now have a writer. See
  [B-33](../bug-triage.md#b-33-six-of-the-twenty-badge-types-can-never-be-awarded).
- **Fixed:** closing a season no longer deactivates other seasons' badges, and
  never deactivates a placing badge.
- **Not recovered:** a King Slayer lost on a live-scored match in a season that
  has already been closed stays lost. The replay only covers the active season,
  because the check stamps the badge with whichever season is active now.
- **Fixed:** reopening a match or marking one a tie now re-runs the badge checks,
  so a badge earned by a result that was later taken away is removed. This needed
  King Slayer to become a history recompute like every other check — until then
  nothing could tell that a King Slayer was stale, because the badge records no
  match.
- **Fixed in the repo (needs the hand-apply, `docs/OPERATIONS.md` §6k):**
  deleting a match now re-runs the badge checks for both teams (migration
  `20261211120000`). Before, a delete reversed the statistics but left every
  badge of both teams as it was until each played again.
  `supabase/tests/match_delete_badges.sql` covers it.
- **Fixed in the repo (needs the hand-apply, `docs/OPERATIONS.md` §6k):** Broom
  Crew, Bully, Chaos Agent, Gatekeeper and Ice Cold can be earned again in the
  same season after they went off (migration `20261211120100`). Before, the
  check tried to add a second row for the season, the database refused it, the
  error was caught, and the badge stayed off. This hit every result path, and it
  would have stopped a delete from giving back a badge that the deleted loss had
  broken. `supabase/tests/match_delete_badges.sql` covers it.
- **Badges are unreachable by keyboard and unreadable by a screen reader.**
  **May be worth treating as a bug rather than documenting.**
- Not confirmed by hand: whether Cool Fun Team is still on the team it was
  granted to, and whether the league considers it a live feature.
- Not confirmed by hand: what the placing badges actually look like on a team
  that has several seasons of them, and whether twelve is enough.
- Not confirmed by hand: how much the badge checks add to finalising a match now
  that they run inside the result's own transaction.
- Assumption: the badge descriptions in the app are accurate statements of the
  criteria. Two are not — Gatekeeper says "Keeps beating teams ranked above them"
  without a number, and Bully says "lower divisions" without saying how much
  lower.

Verified against `717rec` commit `ea5c8f4`; B-32 and B-33 re-verified against the
fixes on `claude/badge-processing-bugs-e03j2p`. The career power score King
Slayer is decided by was changed after that commit — see
[B-35](../bug-triage.md#b-35-a-stale-fourth-career-power-score-formula-decides-one-badge).
