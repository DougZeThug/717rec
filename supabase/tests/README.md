# Supabase SQL smoke tests

Small, dependency-free SQL scripts that assert post-migration invariants.
These now run automatically in CI via
`.github/workflows/supabase-ci.yml` (`db-apply-and-smoke` job) on every PR
that touches `supabase/**`. See `docs/SUPABASE_CI.md` for the full setup.

## Running

```bash
psql "$SUPABASE_DB_URL" -f supabase/tests/seasons_rls.sql
```

Each script uses `\set ON_ERROR_STOP on` and `RAISE EXCEPTION` on failure,
so a non-zero exit code means drift was detected.

## Current tests

- `user_visible_error_hints.sql` — pins which guards carry
  `USING HINT = 'user-visible'`, the opt-in that lets a database message
  reach a user, and that internal messages do not.
- `seasons_rls.sql` — confirms the four canonical RLS policies on
  `public.seasons` are present and attached to the expected roles.
  Backed by the `public.seasons_rls_drift()` helper function.
- `migrations_apply.sql` — sanity check that core tables exist after
  the full migration set (baseline + all migrations) has been applied.
- `score_stats_business_logic.sql` — end-to-end business-rule coverage for
  score/stat RPCs: approving match results, marking ties, deleting completed
  matches with stats reversal, finalizing/reopening live matches,
  update/reverse team stat guardrails, season-stat refreshes, and scorer
  authorization for admins and approved team members.
- `season_rollover_workflow.sql` — end-to-end season rollover coverage for
  partial archive activation, active-season uniqueness, match archival, season
  stats preservation, team counter reset, playoff finalization snapshots, and
  archived-season reactivation guards. Also pins the counter-reset guard added by
  `20260909120000`: archiving an **inactive** season must leave the live
  league-wide team counters and that season's end date alone, while archiving the
  **active** season must still reset them.
- `blind_draw_workflow.sql` — blind draw smoke coverage for public signup
  permissions, admin-only visibility/deletion, public signup counts, settings
  updates, and clear-signups behavior. Its privilege assertions depend on
  migrated grants from `20260723143100_grant_blind_draw_workflow_privileges.sql`,
  not local `GRANT` setup in the smoke script.
- `playoff_status_mapping.sql` — asserts the match → playoff_matches sync
  triggers map every brackets-manager status correctly
  (`map_bm_status_to_playoff_status`): 3 Running → 'in_progress',
  5 Archived → 'archived', and mapped statuses on INSERT (not hardcoded
  'pending').
- `finalize_bracket_standings.sql` — covers the bracket-completion trigger and
  `_do_finalize_bracket_standings`: placements and win/loss + game records for a
  single-elimination bracket, a double-elimination bracket whose grand-final
  reset match is materialized but never played (must not tie both finalists at
  placement 1, and must not count toward any record), a BYE-only participant
  still receiving a placement, and idempotency on re-run.
- `power_unification_admin.sql` — smoke coverage for the power-unification
  admin controls: the applied → reverted → applied round trip, guard behavior on
  a database without the unification, and admin/anon gating on all seven RPCs.
- `power_score_weighted_denominators.sql` — pins the power score formula.
  Asserts that `weighted_win_pct` and `weighted_game_win_pct` are true weighted
  averages (a perfect team reads 1.0 on both whatever it played, so the old
  `100 × average opponent weight` ceiling is gone), that strength of schedule
  still separates identical records, that beating a stronger opponent is worth
  more than beating a weaker one, and that Hidden-division matches are excluded
  from the three weighted terms while still counting in the W-L record (the
  exclusion is one-directional — a Hidden team keeps a rating of its own for
  the admin surfaces that fetch it deliberately).
- `power_score_ties_excluded.sql` — pins Doug's tie rule (`20261006120000`):
  Standings Win % is W ÷ (W + L) and the Power Score match term leaves a tie
  out of top and bottom, while the game term and SOS still count it. The tied
  opponent sits in a heavier division, so SOS reads 0.6 with the tie and would
  read 0.5 without it. Covers a team with a tie, a team with no tie
  (unchanged), a team with only a tie (0, never NULL) and a tie corrected to a
  win. Lookups use `INTO STRICT`, so a missing row fails the test.
- `power_score_historical_opponent_division.sql` — pins that an opponent is
  rated by the division they were **actually in when the match was played**.
  Reproduces the real defect (a team plays in Recreational, drops out, is moved
  to Hidden) and asserts the match still rates at the Recreational weight via
  the weekly snapshot. Also covers: every rated match resolving to a real
  `divisions` row rather than a name, nothing ever resolving to a hidden or
  weightless division, `Hidden2` being caught despite its positive weight,
  division weights being versioned so a re-weight cannot move a past match,
  archived seasons being frozen against routine recomputes while
  `admin_recompute_season_power()` can still move them, and a coverage floor of
  zero `unresolved` matches.
- `power_score_division_override.sql` — pins `20261117130000`: one table that pins
  an opponent's division for one season, read first by
  `v_power_score_team_matches_rated` (`resolved_by = 'manual_override'`). With an
  **empty** table the view is byte-for-byte the old view (md5 of every column of
  every row, against the old body copied from `20261003183939`; the fixture reaches
  all 8 old answers). Covers: an override changes the opponent division and weight of
  that team-season only (winner, games, date and row count stay); it beats the
  snapshot, the archive, the bracket, the division history and the current division,
  and it rates a team that sits in Hidden now; an override to a Hidden or weightless
  division is ignored; the weight is the one the division had on the game date; the
  same team in another season is untouched; a score corrected to a tie keeps its
  override; the Sandbox save path (`upsert_team_season_stats(true)`) keeps the
  numbers and a second run changes nothing, while a routine run leaves an archived
  season alone; anon can read the table and the view and cannot write; row-level
  security is on; the view is still `security_invoker` with the same 14 columns; a
  division an override uses cannot be deleted; `reason` cannot be NULL, empty or
  blank (a CHECK on the column). Worked by hand in the file header.
  **Known blind spot:** CI Postgres has no Supabase default privileges, so a new
  table starts with no grant for anon or signed-in users here. The test opens the
  OTHER tables to anon inside its own rolled-back transaction, and asserts the new
  table's grants as the migration wrote them. But it cannot catch a deleted
  `REVOKE ALL ... FROM PUBLIC, anon, authenticated` line: on Supabase that line
  removes the default write grants, and on CI there are none to remove. Read that
  line in review. There is no fake test for it.
- `division_truth_scripts.sql` — runs the REAL hand-apply scripts
  `supabase/scripts/division_truth_*.sql` on a small league fixture, inside one
  rolled-back transaction (it must run from the repo root: it uses `\i` and `cat` with
  `supabase/scripts/...` paths, as CI does). The dry run (`02a`) writes nothing, and
  the rows it lists as INSERT are exactly the rows script `02` then writes (set
  equality on season, team, division); it lists what it would skip (a stored name
  not in the map, no stored row) and leaves out a team-season a snapshot already
  answers. Pins Doug's exception ("Here for Fireball" = Recreational High), the 3
  explicit rows, a second run that writes 0, reasons that name no person and start
  "League owner, 2026-11-17", a missing dropped-out team or season (the dry run shows
  a "CHECK: script 02 would STOP" row, and script 02 really stops), the preview and
  checks scripts running, the recompute
  (moves one season only, only the score columns, second run 0) and both undo paths
  (path 2 saves the override rows first and a second run adds nothing; path 1 puts the
  saved scores back). The test sets `jit = off` for its transaction: with just-in-time
  compilation on (the default) it takes about 44 s, without it under 1 s. Its "STOP"
  checks catch the error in psql (`LAST_ERROR_MESSAGE`, psql 12 or later), so the log
  shows fifteen expected `ERROR:  STOP: ...` lines (a missing team, a missing season,
  an override row in a seventh season for undo path 2, and twelve for script 07 and the
  scripts after the drop: see below), one expected `ERROR:  cannot drop table ...
because other objects depend on it` (script 07 never uses CASCADE) and thirteen
  expected `ERROR:  division by zero` lines (a deliberate `SELECT 1 / 0` that wipes
  `LAST_ERROR_MESSAGE` before each of those thirteen, so an old message cannot pass a
  new test). It also pins script 00 (a
  season with `is_active` or `playoffs_active` on is a CHECK), script 01 (the first
  backup is never replaced; the verdict says OK, NOTE or CHECK from the keys and the
  saved scores, not the row counts) and script 07, which retires the backup table
  (hand-apply; Doug runs it after the merge, see `docs/OPERATIONS.md` section 6g).
  Script 07 STOPs and drops nothing when a stored six-season score is off by more than
  rounding (power, sos or career: one case each), a saved row has no live row or a
  different record (wins, or a playoff rank that was empty), the old rated view is
  installed, an override row is for a season outside the six, or the override table is
  empty; a gap of 0.0004 passes, and so does the accepted change (power, sos and career
  far from the saved ones, records the same). It also sets a 10 second lock timeout and
  holds the weight-save lock and a share lock on `team_season_stats` and on the override
  table before it looks for the backup (the test reads the setting, `pg_locks` and the
  line order; a real timeout needs a second connection, so it is not run in this file). The real run drops ONLY the backup (the stored scores, the override rows and
  the rated view are the same afterwards), prints the pre-check lines and the verdict,
  and a second run says "already gone". After the drop the test checks that script 06
  still runs (L6b, L6c, L6d and L7 say INFO, "skipped, backup table not found"; with an existing
  but empty backup they say "backup table is empty"), that scripts 03 and 02 STOP with a
  message that names both reasons (first install, retired), that the dry run (02a)
  lists a CHECK row, that undo path 1 STOPs, and that path 2 still reports ("backup
  unavailable") and, with the override-aware view and the overrides in the stored
  numbers, puts the old-rule scores back.
  Everything about 07 before the final section runs in a rolled-back savepoint, because
  the sections after it still need the backup. A section also mimics the LIVE columns (`power_score`
  `numeric(8,3)`, `sos` `numeric(6,3)`, found 2026-11-18; the repo migrations do not
  have these limits) with an `ALTER TABLE` inside a rolled-back savepoint: script 04's
  last line, check L4 of script 06 and undo path 2's report line that compares with the
  rules ignore a gap of 0.0006 or less, and still count or fail a bigger one (L4 fails
  for a closed season outside the six, whether power, sos or career is off, for an
  ARCHIVED season even when it is marked active, and when NO season is live at all
  (the live-season function returns NULL) and a not archived season has a gap; it
  counts on its own line the live season: the active one, else the one with playoffs
  active, and not archived;
  before the recompute L4 says INFO with N team-seasons still different; a gap in
  `career_power_score` alone counts in L4 and in script 04's last line). The sos
  cases use a weight with 4 decimals (0.9637): a stored 0.964 does not count, a stored
  0.963 does (0.0007 off); the exact 0.0006 edge is not built. The strict comparison,
  put back, turns those cases red. Every L4 detail check reads
  `(detail LIKE ...) IS NOT TRUE`, so a NULL detail raises.
- `declined_request_team_change.sql` — asserts a refused join request may be
  aimed at a different team, and that every other lock on `team_memberships`
  still holds (pending rows immovable, no self-approval, no handing the row on,
  approved memberships immovable).
- `member_team_update_guard.sql` — asserts an approved non-admin can rename
  their own team but cannot change `division_id` or the win/loss counters.
  Regression cover for `prevent_member_competitive_field_updates()`, which
  referenced a `teams.is_hidden` column that never existed and therefore threw
  on every non-admin team update.
- `opponent_match_history_winner_id.sql` — asserts
  `get_opponent_match_history` returns `team1_id`, `team2_id` and a `winner_id`
  that is NULL for a tie. Uses two teams deliberately given the same name:
  `teams.name` has no unique constraint, so `winner_name` cannot tell a win
  from a loss and the head-to-head dialog's badge read every result as a loss.
  Also seeds a playoff match: `playoff_matches` scores are `numeric` while the
  `matches` columns are `integer`, and the resulting `UNION ALL` type made the
  function raise on every call (B-39).
- `match_badge_processing.sql` — covers `process_all_match_badges`, the shared
  badge rulebook every result path now calls. Asserts a match finalised through
  live scoring awards the same streak badges the ordinary score path does (B-32:
  before the fix it awarded none), that all fifteen checks dispatch on a decided
  match — which is what catches a mistyped function name, since the team-scoped
  checks resolve through `EXECUTE format(...)` and a failure there would
  otherwise be trapped into a silent no-op — and that a tie, an unfinished match
  and an unknown match id are each reported rather than raised. It also breaks
  one check on purpose and asserts the match result survives, the other checks
  still run, and the failure is reported: the badge checks run inside the
  result's own transaction, so a badge failure must never roll the result back.
  A second block covers King Slayer, the one check that used to judge a single
  pairing: a recreational team beats a competitive one 85 career power score
  above it and earns the badge; a later narrow win must not revoke it (the old
  pairing-scoped check let whichever match ran last decide); and voiding the
  upset must take it away, which nothing could do before, because the badge
  records no match.
- `playoff_places_below_third.sql` — closes one season with `archive_season` and
  one with `finalize_playoffs` over a finished (locked) 8-team bracket. Every team
  gets a place, and two teams that go out in the same losers-bracket round share it.
- `season_placement_badges.sql` — covers both halves of B-33. Asserts a real
  double-elimination bracket closed with `finalize_playoffs` writes champion,
  runner-up **and** third-place badges (only champions were written before);
  that closing a season leaves an earlier season's championship badge active
  while still rotating its own revocable badges (the rotation had no season
  filter); that re-running the placement writer is idempotent (the old INSERT had
  no `ON CONFLICT` and raised `23505`); and that nobody is awarded third place
  when the bracket ranks nobody third, as a single-elimination bracket does not.
- `games_cascade_on_match_delete.sql` — asserts `games.match_id` carries
  `ON DELETE CASCADE`, that `delete_match_with_stats_reversal` removes a
  live-scored match along with its games, rounds and game-players, and that
  `archive_season` completes on a season holding a live-scored finished match.
  Without the cascade both paths raised `23503`, so the admin Scores bin and
  season archiving both failed on any match that had been scored live.
- `match_comments_reactions_cascade.sql` — asserts `match_comments.match_id`
  and `match_reactions.match_id` carry `ON DELETE CASCADE`, that the admin
  delete (`delete_match_with_stats_reversal`), `archive_season` and
  `partial_archive_season` remove a match's comment and reaction with it, and
  that the catch-up migration is idempotent (a key forced back to NO ACTION is
  swapped to cascade, and a second run changes nothing).
- `start_game_with_roster.sql` — asserts starting a game is all-or-nothing:
  one call creates the game and both sides' `game_players`, a second call for
  the same game number replaces the line-ups rather than duplicating them and
  reports that it created nothing, a third player on a side is refused with no
  game row left behind, a match that does not exist is refused rather than
  falling through to a foreign-key error, and somebody who cannot score the
  match is refused. Covers B-67.
- `touch_game_on_round_change.sql` — asserts undoing or editing a round moves
  `games.updated_at` of an in-progress game (`20261120120000`), so completeGame's
  guarded finish matches no row on a stale phone. A delete, a real score edit or a
  move to another game moves it; a thrower-only edit (with the score columns left
  out, or with the same scores sent again as the admin dialog does), an insert,
  and any change to a completed game do not;
  a control game in the same match keeps its old value. A scorer (approved team
  member) undoing the last round under the `authenticated` role moves it too, and
  deleting a game or a match with in-progress rounds still works. It runs the
  guard's own statement after an undo and an admin edit and asserts 0 rows (and
  1 row on an untouched game). Also pins the function (SECURITY DEFINER, pinned
  search path, no EXECUTE for anon or signed-in users) and the trigger shape
  (AFTER, row-level, DELETE and UPDATE OF three columns, not INSERT).
- `admin_audit_triggers.sql` — runs `admin_audit_coverage_drift()` and fails when
  one of the admin audit triggers (`audit_admin_mutation`, `20260701120000`) is
  missing, disabled or narrowed on any of its tables. It does not cover
  `match_rounds` or `games`: see the next entry.
- `live_scoring_audit_triggers.sql` — asserts the audit trail for live-scoring
  corrections (`20261120130000`). A round delete (a scorer's undo too), a real
  round edit, a change to a completed game (a reopen by a scorer, an admin winner
  change) and a game delete each write one `security_audit_log` row naming the
  signed-in user (`live_round_delete`, `live_round_update`, `live_game_change`,
  `live_game_delete`), with the whole old and new row. It writes nothing for the
  normal flow (rounds inserted by a scorer or an admin, a game finished from
  in progress, the touch trigger's `updated_at` write), for a save that changes
  nothing (the same scores sent again, an `updated_at`-only change of a completed
  game), for a caller with no `auth.uid()`, and for a match delete with 2 games and
  3 rounds (the cascaded rows are skipped, 0 rows) or the same through
  `delete_match_with_stats_reversal`. A thrower-only change does write a row. It
  proves the audit is failure-safe: a `CHECK (false)` on `security_audit_log` inside
  a savepoint makes every audit write fail, and an admin round edit and a scorer
  undo still land. It pins the function (SECURITY DEFINER, pinned search path, no
  EXECUTE for anon or signed-in users), the three triggers (AFTER, row-level, the
  right events, no INSERT, the WHEN clause on the games UPDATE trigger) and the
  drift helper `live_scoring_audit_coverage_drift()`, which it also shows flags a
  dropped, disabled or widened trigger and a missing function. The log holds two
  expected `WARNING:  audit_live_scoring_correction failed on ...` lines (case 9
  fails the audit on purpose).
- `match_delete_audit.sql` — asserts the match delete log (`20261121120000`). An admin delete through `delete_match_with_stats_reversal` (an open match, and a completed match that is not archived) and a delete with no signed-in person each write one `match_delete` row in `security_audit_log` with the whole old row (`user_id` empty for the no-person case). `archive_season` and `partial_archive_season` move completed matches into `matches_archive` and write 0 rows; a refused non-admin delete writes 0 rows. A `CHECK (false)` on `security_audit_log` shows the delete still lands when the audit fails (one expected `WARNING:  audit_match_delete failed on matches DELETE: ...` line). It pins the function (SECURITY DEFINER, pinned search path, no EXECUTE for anon or signed-in users) and the trigger (AFTER, row-level, DELETE only, no WHEN, enabled).
- `match_delete_badges.sql` — asserts that deleting a match re-checks the badges
  of both teams (`20261211120000`), that the delete runs no dynamic SQL and
  refuses a signed-in account with no profile (`20261217161809`), and that five badges can be earned again in
  the same season after they were switched off (`20261211120100`). Deleting the
  4th straight win takes away Hot Streak (winner) and Cold Streak (loser).
  Deleting the upset takes away King Slayer; that delete runs as a signed-in
  admin (role `authenticated`), as the app does. The delete returns
  `badge_checks_run`: 18 for a played match (the same as
  `process_all_match_badges` on a match of the same two teams), 18 for a tie and
  for a game against a team in Hidden, 9 when one team is missing, 0 for an
  unplayed match, with an empty `badge_errors`. Anon cannot run the delete;
  nobody but the database can run the Broom Crew, Bully, Chaos Agent, Gatekeeper
  and Ice Cold checks; the badge rows of an archived season do not change.
  Broom Crew is earned, lost and earned again in the same season (one row, no
  error; before `20261211120100` the INSERT hit the unique key, `23505`, the
  error was trapped and the badge stayed off), and deleting the loss that broke
  it gives it back. It pins the md5 of the 6 new function bodies to the values
  in `docs/OPERATIONS.md` section 6k, step 4 (Doug's production post-check), so
  a later change to one of these functions must update both. Last, a broken
  `award_bully_badge` (swapped in until the
  ROLLBACK) shows in `badge_errors` while the delete and the counter reversal
  still land. Every fixture match gets its own `created_at` and `date`: `now()`
  does not move inside one transaction, so "the last 3 matches" would be random.
  The King Slayer case runs before any other delete: a database rebuilt from the
  repo also has the statement-level `trigger_cleanup_orphaned_stats`
  (`20260108005302`, not live: `docs/audits/open-follow-ups.md` row c), which
  drops the archived season's stats rows on any match delete.
- `access_rules.sql` — acts as a visitor, a player, a person with a pending
  request, a signed-in account with no profile and an admin, and tries what each
  must not do (`20261224172658`): run an admin action, choose a time, post an
  announcement, hide or backdate a join request, answer for a closed season, end
  a game the rounds do not support, change a played line-up or a finished game's
  rounds, or read hidden badges, players, fallback brackets and recap drafts. The
  normal action next to each one must still work. Section 8 (`20261230132632`):
  opted-out teams, message reactions and the past weights of hidden divisions.
- `username_availability.sql` — asserts `is_username_taken(text)`, the profile
  form's name check, answers past RLS: as an ordinary player a plain read of
  another player's profile finds nothing, while the function reports that name
  as taken. The player's own name and a free name read as not taken, the match
  is exact like `profiles_username_unique`, and only signed-in users may call it.
- `head_to_head_records.sql` — pins the head-to-head counts the app shows, from
  both live readers: `get_head_to_head_records` (a wrapper over the view
  `v_head_to_head`) and `get_batch_head_to_head`. One fixture, worked out by hand
  in the file: regular-season, playoff and archived matches all count, a match
  with the sides swapped reads from the right side, and a tie or an unfinished
  regular-season or archived match is left out. Also pins the win % order, the
  mirrored rows for `get_head_to_head_records(NULL)`, a row of zeros for a pair
  that never met, and no row for a team paired with itself. Two quirks are pinned
  as today's behaviour (nobody chose them): a completed match with a winner and
  no loser is dropped by the view but counted by `get_batch_head_to_head`, and a
  playoff match with a winner and loser counts in both whatever its status
  (`in_progress` and `pending` included).
- `_bootstrap.sql` — CI-only Supabase stubs (auth/storage/roles/realtime
  publication). Files prefixed with `_` are helpers and are skipped by
  the smoke runner.

The core tables themselves come from
`supabase/migrations/00000000000000_baseline.sql` (see
`docs/SUPABASE_CI.md`), which recreates the pre-migration dashboard-era
schema so the whole chain can replay on an empty database.

## Adding a new smoke test

1. Create `supabase/tests/<topic>.sql` (no leading underscore).
2. Start with `\set ON_ERROR_STOP on`.
3. `RAISE EXCEPTION` on drift; print `RAISE NOTICE` on success.
4. Open a PR and confirm the `db-apply-and-smoke` CI job picks it up.

## Drift-prevention rule

Any future migration that touches `public.seasons` policies MUST keep
`Anyone can view seasons` for role `public` (or an equivalent
`TO anon, authenticated` SELECT policy). Public read is intentional —
standings, history, and the marketing site depend on it.

See `docs/RLS_NOTES.md` for the full access model.
