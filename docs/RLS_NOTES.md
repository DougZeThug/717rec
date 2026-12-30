# RLS notes

Plain-English notes on intentional Row-Level Security decisions that future
contributors should not silently undo. Pair this with the per-table policies
visible in the Supabase dashboard.

## `public.seasons`

Seasons metadata (name, dates, active flag, champion ids, archive flag) is
public information. The marketing site, standings pages, and history views
all read it without an auth session.

### Canonical policies

| Policy                    | Cmd    | Role            | Rule                      |
| ------------------------- | ------ | --------------- | ------------------------- |
| Anyone can view seasons   | SELECT | `public`        | `true`                    |
| Admins can insert seasons | INSERT | `authenticated` | `current_user_is_admin()` |
| Admins can update seasons | UPDATE | `authenticated` | `current_user_is_admin()` |
| Admins can delete seasons | DELETE | `authenticated` | `current_user_is_admin()` |

### Drift-prevention rule

Any migration touching `public.seasons` policies MUST keep
`Anyone can view seasons` for role `public`, or replace it with an
equivalent `TO anon, authenticated` SELECT policy. **Do not narrow
public read without product review** — it will break logged-out league
pages.

### Verifying

After any migration that touches seasons policies, run:

```bash
psql "$SUPABASE_DB_URL" -f supabase/tests/seasons_rls.sql
```

Or query the helper directly:

```sql
SELECT * FROM public.seasons_rls_drift();
-- 0 rows = healthy
```

### History

The seasons read policy has been dropped or rewritten multiple times in the
past (`20260202182410`, `20260410153406`). The
`<ts>_seasons_rls_canonical.sql` migration pins the intended state and adds
the drift detector so the next accidental narrowing is caught fast.

## `public.team_season_stats`

Season stats are public. Stats, History, Insights, team pages and the public
MCP tools read them without an auth session.

- Keep `Anyone can view team season stats` (SELECT, `public`, `true`).
- Writes stay admin-only (`current_user_is_admin()`).
- **Do not remove public read** — the pages go empty with no error.
- Verify: `psql "$SUPABASE_DB_URL" -f supabase/tests/team_season_stats_rls.sql`

## `public.power_score_division_override`

- Signed-out and signed-in visitors can read the team, season, and division
  keys for overrides that point to a rateable division. Public scoring uses
  these keys through `v_power_score_team_matches_rated`.
- Reasons and entry times are internal. Do not restore table-wide public read.
- Writes remain limited to the service role and database owner.
- Verify on a throwaway database: `psql "$SUPABASE_DB_URL" -f supabase/tests/power_score_division_override.sql`.

## Accepted linter warnings (2026-10-03)

The Supabase linter reports ~217 warnings that are intentional. Do not "fix"
them without reading this section.

### GraphQL exposure (161 warnings)

Lints 0026/0027 flag every table and view visible in the GraphQL schema to
`anon` / `authenticated`. This app does not use pg_graphql at all — all data
access goes through PostgREST, and the flagged objects are public league data
(standings, teams, stats, schedules) that the public pages serve by design.
Accepted: the exposure matches the intended public read access.

### SECURITY DEFINER functions executable by anon (7)

These are public on purpose — public pages or RLS policies call them:

- Public page data: `get_batch_head_to_head`, `get_blind_draw_signup_count`,
  `get_season_team_power_scores`, `get_season_week_number`
- RLS policy helpers (revoking breaks the policies): `current_user_is_admin`,
  `user_can_score_match`, `user_is_team_member`

Note (2026-11-23): `get_team_badges`, `get_all_team_badges`, `get_season_badges` and
`get_participants` were not called by the app (no caller in `src` or
`supabase/functions`). Migration `20261123120000_drop_dead_db_objects.sql` dropped
them. Doug applied it on live on 2026-11-23 (`docs/OPERATIONS.md` section 6i). The
count was 13 before and 9 after. `20261230132632` took out two more:
`get_opponent_match_history` now runs with the visitor's rights, and
`is_team_opted_out_active` moved to the `private` schema. **The names above match a
live read of 2026-12-30, which lists exactly these 7.**

### SECURITY DEFINER functions executable by authenticated (34)

Per a live read of 2026-12-30, exactly 34. It is the 7 above, plus these
27, which the client calls as a signed-in admin or scorer (match approval, live
scoring, season lifecycle, seeding, admin power tools):

- Match results and deletes: `approve_match_result`, `resubmit_match_result`,
  `mark_match_as_tie`, `delete_match_with_stats_reversal`
- Live scoring: `start_game_with_roster`, `finalize_live_match`, `reopen_live_match`
- Season lifecycle: `activate_season_with_partial_archive`, `archive_season`,
  `partial_archive_season`, `finalize_playoffs`, `finalize_bracket_standings`,
  `replace_playoff_games`
- Seeding: `batch_update_team_seeds`, `reset_division_seeds`, `validate_division_seeds`
- Admin power tools: `admin_get_pre_unification_season_stats`,
  `admin_get_pre_unification_team_power`, `admin_power_unification_status`,
  `admin_reapply_power_score_unification`, `admin_recompute_season_power`,
  `admin_revert_power_score_unification`, `admin_revert_power_score_weights`,
  `admin_set_power_score_weights`
- Other helpers: `reconcile_team_counters`, `is_username_taken`, `user_belongs_to_team`

Admins are authenticated users, so these must keep the authenticated grant; each
function checks admin/scorer rights internally.

Write that check as `IF public.current_user_is_admin() IS NOT TRUE THEN`, never
`IF NOT ...`. Since `20261224172658` the function answers false for a signed-in account
with no `profiles` row (production used to answer NULL, and `IF NOT NULL` does not
raise). It still answers NULL when nobody is signed in (SQL editor, cron, service role):
owner scripts, and making someone an admin in the SQL editor, need that.

Everything else was revoked in the 2026-10-03 lockdown migration: badge
awarding, stat recalculation and trigger helpers are no longer callable by anon or
authenticated. (The 2026-11-23 advisor list above is the current truth. It still shows
`finalize_playoffs` and `finalize_bracket_standings` as callable by signed-in users.)

## Security scan fixes (2026-12-24)

Migration `20261224172658`, applied on production through Lovable.
Test: `supabase/tests/access_rules.sql`.

- **Times are the server's.** `pin_client_timestamps` / `pin_message_history` set them on
  blind draw sign-ups, comments, messages, team requests, join requests and season answers.
  They act on the API roles only; owner scripts can still set a time.
- **Announcements** are admin-only, in the message rules and not just in the form.
- **Join requests:** teammates read approved members only. Only an admin declines.
- **Season answers:** approved members only, and only for the active season with
  confirmation open.
- **Public reads match the pages:** inactive players who never played, badges the app
  hides, the Challonge fallback while it is off, and unpublished recap versions and
  graphics are admin-only.
- **Live scoring:** `enforce_scored_game_result` lets a team member end a game only with
  the score its rounds add up to (21, win by 2: the same numbers as
  `src/utils/liveScoring/rules.ts`; change both). A line-up locks at the first round, the
  rounds lock when the game ends. Admins can correct all of it.
- **Team requests:** approved members only (`20261224180121`). The server also
  sets the times on reactions, profiles, players, line-ups, games and rounds; a game's end
  time follows its status (`pin_game_completed_at`).
- **Profiles:** the update rule must not read `profiles` itself. It did from 2026-04-10, and
  Postgres refused every profile save ("infinite recursion"). Ask through a
  `SECURITY DEFINER` function, as it does now.
- **Live results:** only an admin can run `finalize_live_match` (Doug, 2026-12-24: an
  admin confirms each live result before it counts). The player stats views read
  completed matches only, so rounds and line-ups a team typed count for nothing before
  that. Test: `score_stats_business_logic.sql`.

## Security scan fixes (2026-12-30)

Migration `20261230132632`, applied on production through Lovable.
Test: `supabase/tests/access_rules.sql`, section 8.

- **Opted-out teams:** only the service role reads `team_season_opt_out`. The read rule on
  `teams` asks `private.is_team_opted_out_active`. Visitors must be able to run it, so it
  sits in a schema that the web API does not serve. Do not move it back to `public`.
- **`get_opponent_match_history`** is `SECURITY INVOKER`, so a team that opted out of the
  active season is left out of it, for everybody. Its tables are public.
- **Message reactions** need a sign-in, like the messages.
- **`division_weight_history`:** visitors read the divisions in `v_division_rateable`, the
  only ones the Power Score view uses. Admins read all (the division delete check needs it).

Rules for one action are OR-ed. Never add a strict rule next to an old loose one: drop
the old one in the same migration.

### Public on purpose (do not "fix")

- **`divisions` and `brackets`, Hidden ones included.** The Power Score and team views read
  them with the visitor's rights. Hiding a row would change the scores and records visitors
  see, and a Hidden team's past matches still count. The page leaves Hidden out itself.
  Without the row, `v_team_details` calls a dropped-out team "Recreational", and it comes
  back into the standings.
- **The match rows of a finished bracket whose drawing is not complete.** The drawing is
  left out because it looks wrong, not because it is secret: the same results are on the
  History page, and the page reads these rows to know that the drawing is not complete.
- **A team scores its own live match.** That is how league night works. The database
  limits each round to a possible score, and nothing counts before an admin confirms it.
- **`get_blind_draw_signup_count`.** Home shows how many people signed up. It returns a
  number, never a name.
- **`hero-cards` bucket.** Flyers are made to be shared. File names are random and only
  admins can list them.

- **`recap-image` edge function.** A crawler cannot send a key, and `recap-graphics` is a
  private bucket (this workspace blocks public ones). The function reads with the
  publishable key, so the storage rule still decides: published recap graphics only.

### Backup tables

9 power-score backup tables were dropped on 2026-10-03. The two
`team_*_pre_unification` tables remain because the admin power-migration
review/revert tool (`PowerMigrationService`) still reads them; they keep RLS
enabled with no policies (deny all) until that tool is removed.
