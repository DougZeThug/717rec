# Power Score System

The Power Score is 717REC's team rating. It combines how often you win, how
strong your opponents were, and how many individual games you take, into a
single 0-100 number.

## Scale and Storage

| Context                        | Scale | Example |
| ------------------------------ | ----- | ------- |
| Database (`team_season_stats`) | 0-1   | `0.858` |
| View (`v_team_details`)        | 0-100 | `85.8`  |
| UI Display                     | 0-100 | `85.8`  |

The `normalizePowerScore()` utility handles conversion between these scales.

`power_score` is **nullable**. The view returns `NULL` for a team that has not
played a match. Always handle null — `formatPowerScore()` renders `—` for it.

## Calculation Formula

There are two SQL definitions. Standings, team pages and per-season records use
`power_score_100()`. Career rankings use `power_score_100_career()`.

**The three weights are admin-adjustable.** The live triple is the latest row
of `power_score_weight_history` (seeded 40/45/15), and the two SQL functions
are _regenerated_ from it by the admin **Power Score Sandbox** tab
(`admin_set_power_score_weights()` — see the sandbox architecture below). The
formulas here show the default weights.

**Standings / season — `power_score_100()`** (no floor; default 40/45/15):

```
Power Score = (weighted match win rate × 40)
            + (weighted game win rate   × 15)
            + (strength of schedule     × 45)
```

**Career — `power_score_100_career()`** (earned schedule credit):

```
performance = (weighted match win rate × 40 + weighted game win rate × 15) / 55
scheduleCredit = min(1, performance / 0.30)

Career Power Score = (weighted match win rate × 40)
                   + (weighted game win rate   × 15)
                   + (strength of schedule     × 45 × scheduleCredit)
```

The `55` performance denominator is not a constant of its own — it is the
match weight plus the game weight, and follows them when the triple changes.
The `0.30` floor stays fixed whatever the weights.

A single rough season should not crush a live standing, so the floor applies only
to the long-run career rating. `v_team_details` and `v_team_season_agg` expose both
numbers: `power_score` (plain) and `career_power_score` (floored). `team_season_stats`
stores both per season.

| Term                           | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Weighted match win rate**    | `SUM(win × opponent division weight) / SUM(opponent division weight)`, over wins and losses only. A true weighted average on a 0-1 scale. Beating a strong opponent counts more than beating a weak one, but winning every match still reads as 1.0 whoever you played. **A tie leaves both the top and the bottom** of this term, the same as Win % = wins ÷ (wins + losses) (migration `20261006120000_exclude_ties_from_win_rate.sql`). A team with no rated win or loss (only ties) reads 0 on this term. |
| **Strength of schedule (SOS)** | Average `division_weight` of the opponents faced, clamped to `[0.1, 1.0]`. This is the term that rewards a harder schedule. It is **not** the average power score of opponents.                                                                                                                                                                                                                                                                                                                               |
| **Weighted game win rate**     | `SUM(game wins × opponent weight) / SUM(total games × opponent weight)`. Same weighted-average shape as the match term. Games from a tied match still count here, and the tied opponent still counts in SOS: the games were played and the opponent was faced.                                                                                                                                                                                                                                                |
| **Performance** (career only)  | The blend of the two win-rate terms on a 0-1 scale. A team at 0.30 performance keeps 100% of its SOS credit; a team at 0.15 performance keeps 50%. This lowers the career floor for teams with very poor long-run records without touching teams above the threshold.                                                                                                                                                                                                                                         |

### Division weights

> **Never copy weight values into code, tests, or documentation.** `divisions`
> is edited through the admin UI (`src/services/DivisionService.ts`), so it holds
> rows and values no migration ever created. The values seeded in the migrations
> are **not** the live ones. Always resolve a `division_id` and read
> `divisions.division_weight`. The live table is the only source of truth, and
> the admin Divisions screen is the place to see it.

Weights are versioned in `division_weight_history`, written by a trigger on
`divisions`. A match is rated with the weight that was in effect **on the match
date**, so re-weighting a division no longer rewrites finished seasons. That
history starts at the migration that introduced it — earlier weight edits were
never recorded.

The strength-of-schedule term is held between 0.1 and 1.0. A perfect team (every
decided match and game won) scores win points + game points + SOS points × SOS.
With 40/45/15 and a schedule that averages 0.925, that is
40 + 15 + 45 × 0.925 = 96.625 (pinned in
`supabase/tests/power_score_weighted_denominators.sql`). It reaches 100 only when
the average opponent weight on the match dates is 1.0 or more. Read the live
weights from `divisions`. Do not copy them here.

### Which division a team counts as

An opponent is rated by the division they were in **when the match was played**,
not the division they sit in today. This matters because there is no "withdrawn"
flag: a team that drops out is moved to the `Hidden` division, which overwrites
their real division with no history.

`v_power_score_team_matches_rated` resolves this through a chain, and **every
step returns a real `divisions.id`** — no step turns a division _name_ into a
weight. Names cannot be reversed: `division_name` has several writers with
different meanings, and for a season with two brackets in one display division
it holds synthetic strings like `'Intermediate 1'` that match no row in
`divisions` at all.

| Priority | Source                                                                   | `resolved_by`                 |
| -------- | ------------------------------------------------------------------------ | ----------------------------- |
| 0        | a row in `power_score_division_override` for that team and season        | `manual_override`             |
| 1        | newest weekly snapshot at or before the match date                       | `snapshot_at_date`            |
| 2        | earliest snapshot that season                                            | `snapshot_earliest_in_season` |
| 3        | `team_details_archive.division_id`, cross-checked against `divisionname` | `archive_division_id`         |
| 4        | playoff bracket participation                                            | `bracket_division_id`         |
| 4b       | the division a team had before it was moved (`team_division_history`)    | `division_history`            |
| 5        | current `teams.division_id`                                              | `current_division`            |
| 6        | last division ever observed for that team                                | `last_known_division`         |
| 7        | nothing resolves → dropped from the weighted terms only                  | `unresolved`                  |

The override (priority 0) holds a real `divisions.id` and a written reason. Its
division must be rateable, so a row pointing at a Hidden or weightless division is
ignored and the chain runs as before. It was added for Spring 2025, Summer 1 2025,
Summer 2 2025 and three dropped-out teams (`docs/OPERATIONS.md` section 6g; built
2026-11-17, applied to the live database on 2026-11-18: 86 rows). The rule above still holds for the view: it reads ids,
never names. Doug's script is the one place a stored name becomes an id. A row added
by hand later can silently replace a snapshot, archive or bracket answer: run check L1
(`supabase/scripts/division_truth_06_checks.sql`) after any hand-written row.

Hidden and weightless divisions are filtered out by `v_division_rateable`, so
the chain can never resolve to one. Seasons listed in
`division_archive_distrust` skip step 3.

Coverage is inspectable:

```sql
SELECT resolved_by, count(*) FROM v_power_score_team_matches_rated GROUP BY 1;
```

**W-L records are never affected** — an opponent whose division cannot be
found does not remove an otherwise eligible match from `matches_played`,
`wins`, `losses`, `game_wins` and `game_losses`. Only the three weighted terms
filter.

Keeping Hidden teams out of public listings is a separate, read-layer concern:
the frontend skips them in `src/utils/teamGrouping.ts` and the MCP
`get_standings` / `list_teams` tools skip them via `isHiddenDivision()`. A
Hidden team still gets a rating of its own, because the career rankings table
(`useCareerRankings({ includeHidden: true, tableOnly: true })`) and the admin power-migration
comparison fetch them deliberately and expect a number.

### Archived seasons are frozen

Once `seasons.is_archived` is true, `upsert_team_season_stats()` stops updating
that season's `power_score`, `career_power_score`, `sos` and `division_name`
(unless it is called with `p_include_archived = true`, which the weight sandbox
does). Editing a division, a division weight or a team cannot move a finished
season. Saving new Power Score weights, a one-off migration, or
`admin_recompute_season_power(season_id)` can.

## Career Power Score

Career score is a **different** number from the season score, and it is computed
**twice**: client-side in `src/services/career/calculateCareerPowerScore.ts` for
everything on screen, and in SQL by `calculate_career_power_score()` for the
badge checks, which run inside the result's own transaction. It is not the
season formula.

> **The two must stay identical.** They drifted for five months and decided the
> King Slayer badge on a number 41 points from the one on screen — see B-35 in
> `docs/product-description/bug-triage.md`. They are now held together the same
> way the season weights are: `supabase/tests/career_power_score_parity.sql` and
> `src/services/career/__tests__/calculateCareerPowerScore.test.ts` assert the same
> fixtures with the same expected totals, and each names the other. Change
> one side without the other and CI fails. The bye fixture (18) has its twin in
> `src/services/career/__tests__/careerTotalsPaths.test.ts`.

```
Career = weighted average of season Power Scores   (weighted by matches played)
       + playoff bonuses                            (capped by division strength)
```

Bonuses:

| Bonus                    | Value                          |
| ------------------------ | ------------------------------ |
| Championship             | `7 × weight²`                  |
| Runner-up                | `4 × weight²`                  |
| Playoff record over .500 | `(winRate − 0.5) × 4 × weight` |
| Competitive playoff win  | `+0.5` each                    |

A playoff **bye** (a winner and one empty team slot) is not a win in either
playoff row above. The app filters byes out with
`src/utils/career/isPlayedPlayoffMatch.ts`, and the SQL twin has the same condition.

`weight` is the **live** `divisions.division_weight` of the division the result
happened in — resolved in `src/utils/career/divisionBonusWeight.ts`, never
hardcoded. Only the _name_ mapping lives in code, because
`team_season_stats.division_name` holds synthetic labels ("Intermediate 1",
"Intermediate 2") that match no row in `divisions`.

The title and runner-up bonuses are **squared** on purpose. The base career
score already carries schedule strength through the season SOS term, so a
linear bonus let a team that dominated a soft division out-earn a mid-pack
Competitive team. Squaring keeps a Competitive title at full value while
shrinking a soft-field title toward the schedule it was won against.

The total bonus cap is also **scaled by division strength**:

```
Cap = 15 × (max weight of divisions where bonuses were earned)²
```

A team that won three titles in Intermediate (weight 0.7) can gain at most
`15 × 0.7² = 7.35` bonus points, while a team that earned its bonuses in
Competitive (weight 1.0) can gain the full 15. This prevents a pile of soft-
division titles from saturating the same ceiling as a strong-division record.

If no title, runner-up, or playoff division is provided, the cap falls back to
`15 × (current division weight)²`, so the limit is always tied to a real division.

### The SQL twin

`calculate_career_power_score(team_id)` mirrors all of the above
(`supabase/migrations/20261223193000_career_score_ignores_byes.sql`). Two
details are worth knowing:

- It reads `COALESCE(career_power_score, power_score)` per season, exactly as the
  client does — the floored career value, falling back to the plain standings one
  for rows written before the two were split.
- `resolve_division_bonus_weight(name)` is the SQL twin of
  `src/utils/career/divisionBonusWeight.ts`: exact name, then the synthetic
  season labels, then the base tier word. A name that matches nothing, a blank
  name, or a matched division with no weight is **unrated** (`NULL` in SQL, `null`
  in TypeScript): the career bonus leaves it out instead of using a default
  weight, and a matched division with no weight stops the lookup. A weight of 0 is
  a real 0. Like the client, it **never** holds a weight value — the old SQL did, in a hardcoded
  `CASE`, and could not see an admin re-weight a division. `divisions.name` has
  no unique constraint, so it resolves duplicates the way the client's map does
  (greatest name wins).

Only `recompute_kingslayer_badge()` calls it. Nothing else in the database
computes a career score, and no table or view stores one — both sides compute it
on demand, every time.

## Data Flow

```
matches + playoff_matches
        ↓
v_power_score_match_source            (shared match set; byes excluded)
        ↓
v_power_score_team_matches            (one row per team per match, + match_date)
        ↓
v_power_score_team_matches_rated      (+ opponent division AS OF match_date,
                                         its weight as of the same date,
                                         and resolved_by)
        ↓
v_power_score_components              (weighted_win_pct, sos, weighted_game_win_pct)
        ↓
power_score_100()                     ← generated from power_score_weight_history
        ↓
   ┌────┴─────────────────────┬──────────────────────────┐
v_team_details (0-100)   v_team_season_agg (0-1)   get_season_team_power_scores
   ↓                          ↓                          ↓
Standings UI            team_season_stats          power_score_snapshots
                        (History, Career)          (trends, movers)
```

`upsert_team_season_stats()` copies `v_team_season_agg.power_score` into
`team_season_stats`. It takes no season parameter — it re-derives every season
on every call, so a formula change propagates broadly at once. **Archived
seasons are exempt**: their `power_score`, `career_power_score`, `sos` and
`division_name` are frozen (see above), except that saving new Power Score
weights recomputes them too (`upsert_team_season_stats(true)`, migration
`20260820120000_power_score_weight_sandbox.sql:261,321`).

### The weight sandbox

The weights inside `power_score_100()` / `power_score_100_career()` are data,
not literals (migration `20260820120000_power_score_weight_sandbox.sql`):

- `power_score_weight_history` — append-only triple history, latest row wins.
  Seeded 40/45/15; public read; written only by the admin RPCs.
- `admin_set_power_score_weights()` / `admin_revert_power_score_weights()` —
  validate, record, regenerate both functions (OID-preserving
  `CREATE OR REPLACE`, so no view is recreated), then
  `upsert_team_season_stats(true)` — all in one transaction, archived seasons
  included.
- `get_power_score_weights()` — current + previous triple, readable by anyone
  (the Help page quotes the live weights via `usePowerScoreWeights`).

The client mirror lives in `src/utils/powerScore/weights.ts` and powers the
admin **Power Score Sandbox** tab's live previews
(`src/components/admin/power-sandbox/`). Its fixture triples are asserted on
both sides (`weights.test.ts` ↔ `supabase/tests/power_score_weight_sandbox.sql`)
so SQL and TS cannot drift silently. Runbook for applying the migration:
`docs/OPERATIONS.md` §6b.

## Utilities in This Directory

| File                     | Purpose                                     |
| ------------------------ | ------------------------------------------- |
| `normalizePowerScore.ts` | Converts between 0-1 and 0-100 scales       |
| `formatPowerScore.ts`    | Renders a score to 1 decimal, `—` when null |

## Related Code

- `src/utils/colors/powerScoreColors.ts` — color bands and the `stroke-*` ring
  variant. Both share one set of thresholds (85/70/60/50/40/30/20). The bands
  did not need to change when the floor was lowered; they already cover the full
  0-100 range and now bottom-tier teams will simply fall into the red/purple
  bands they previously could not reach.
- `supabase/migrations/20260809120000_power_score_shared_match_source.sql` —
  `power_score_100()` and the component views
- `supabase/migrations/20260811210000_power_score_weighted_denominators.sql` —
  weighted denominators
- `supabase/migrations/20260812130000_power_score_historical_opponent_division.sql`
  — the resolution chain, `division_weight_history`, and the archived-season
  freeze
- `supabase/migrations/20260818194322_3a510dc9-8b2a-4e99-a42d-933ff97807d3.sql`
  — the standings/career formula split (earned-schedule floor on career only)
- `supabase/migrations/20260820120000_power_score_weight_sandbox.sql` — the
  admin-adjustable weights (see "The weight sandbox" above)
- `supabase/migrations/20260901120000_career_power_score_match_app.sql` — the
  SQL career formula and `resolve_division_bonus_weight()` (see "The SQL twin")
- `src/integrations/supabase/types.ts` — auto-generated, never edit by hand
