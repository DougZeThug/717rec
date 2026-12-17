\set ON_ERROR_STOP on

-- A match delete re-checks badges (20261211120000), and five badges can be
-- earned again after they were switched off (20261211120100).
--
-- Kept in its own file, not in match_badge_processing.sql: that file swaps in a
-- broken award_bully_badge until its ROLLBACK, and these cases need the real one.
--
-- Cases:
--   1. Deleting the 4th straight win takes away Hot Streak (winner) and Cold
--      Streak (loser).
--   2. Deleting the upset takes away King Slayer.
--   3. badge_checks_run is 18 for a played match, the same as
--      process_all_match_badges on a match of the same two teams; 18 for a tie
--      and for a game against a team that dropped out to Hidden; 9 when one
--      team is missing; 0 for an unplayed match.
--   4. Case 2 runs as a signed-in admin (role authenticated), as the app does:
--      18 checks, no errors. Anon cannot run the delete; signed-in users can.
--      Nobody but the database can run the Broom Crew, Bully, Chaos Agent,
--      Gatekeeper and Ice Cold checks. Cases 2 and 4 run first: see the note
--      there.
--   5. Badge rows of an archived season (a placement badge and performance
--      badges) do not change. Hot/cold streak rows are left out of that
--      fixture on purpose: the streak check switches off a team's old-season
--      streak rows, as every score save already does.
--   Part 3 (block 2): a team earns Broom Crew, loses it, then earns it again
--      in the same season (active, one row, no error); and deleting the loss
--      that broke Broom Crew gives it back. Block 2 also pins the md5 of the 6
--      new function bodies to the values in docs/OPERATIONS.md 6k, step 4.
--   6. LAST (block 3): a check that fails is reported in badge_errors, and the
--      delete and the counter reversal still land. It swaps in a broken
--      award_bully_badge until the ROLLBACK, so nothing may run after it.
--
-- The checks read "the last 3 (or 6) matches" by created_at, and the streak by
-- date. now() is the same inside one transaction, so every fixture match gets
-- its own created_at and date by hand (day N = 2026-03-01 19:00 UTC + N days).
--
-- Every comparison uses IS DISTINCT FROM, so a missing key (the old function
-- returned no badge_checks_run) fails instead of passing as NULL.

BEGIN;

-- A completed match in the fixture's active season. p_winner NULL is a tie.
CREATE FUNCTION pg_temp.mdb_match(p_id uuid, p_team1 uuid, p_team2 uuid, p_winner uuid,
                                  p_team1_games integer, p_team2_games integer, p_day integer)
RETURNS void
LANGUAGE sql
AS $$
  INSERT INTO public.matches (id, team1_id, team2_id, season_id, round_number, iscompleted,
                              winner_id, loser_id, team1_game_wins, team2_game_wins,
                              date, created_at)
  VALUES (p_id, p_team1, p_team2, '00000000-0000-0000-0000-0000009d0b02', p_day, true,
          p_winner,
          CASE WHEN p_winner IS NULL THEN NULL
               WHEN p_winner = p_team1 THEN p_team2 ELSE p_team1 END,
          p_team1_games, p_team2_games,
          timestamptz '2026-03-01 19:00:00+00' + make_interval(days => p_day),
          timestamptz '2026-03-01 19:00:00+00' + make_interval(days => p_day));
$$;

-- Is this badge on for this team in the fixture's active season?
CREATE FUNCTION pg_temp.mdb_on(p_team uuid, p_type text)
RETURNS boolean
LANGUAGE sql
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_badge_events
    WHERE team_id = p_team AND badge_type::text = p_type
      AND season_id = '00000000-0000-0000-0000-0000009d0b02' AND is_active);
$$;

-- Row count and md5 of every badge row of the archived season.
CREATE FUNCTION pg_temp.mdb_archived_fingerprint()
RETURNS text
LANGUAGE sql
AS $$
  SELECT count(*) || ':' || COALESCE(md5(string_agg(
           id::text || '|' || team_id || '|' || badge_type || '|' || is_active || '|'
           || awarded_at || '|' || COALESCE(metadata::text, ''), ',' ORDER BY id)), '')
  FROM public.team_badge_events
  WHERE season_id = '00000000-0000-0000-0000-0000009d0b01';
$$;

-- ---------------------------------------------------------------------------
-- Block 1: Part 2, cases 1-5.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_admin    uuid := '00000000-0000-0000-0000-0000009d0a01';
  v_prior    uuid := '00000000-0000-0000-0000-0000009d0b01';  -- archived season
  v_season   uuid := '00000000-0000-0000-0000-0000009d0b02';  -- active season
  v_div      uuid := '00000000-0000-0000-0000-0000009d0c01';
  v_div_weak uuid := '00000000-0000-0000-0000-0000009d0c02';
  v_div_top  uuid := '00000000-0000-0000-0000-0000009d0c03';
  v_div_hid  uuid := '00000000-0000-0000-0000-0000009d0c04';
  v_a        uuid := '00000000-0000-0000-0000-0000009d0e01';
  v_b        uuid := '00000000-0000-0000-0000-0000009d0e02';
  v_underdog uuid := '00000000-0000-0000-0000-0000009d0e03';
  v_titan    uuid := '00000000-0000-0000-0000-0000009d0e04';
  v_e        uuid := '00000000-0000-0000-0000-0000009d0e05';
  v_f        uuid := '00000000-0000-0000-0000-0000009d0e06';
  v_hidden   uuid := '00000000-0000-0000-0000-0000009d0e07';
  v_fp_before text;
  v_ref       jsonb;
  v_result    jsonb;
  v_fn        text;
  v_refused   boolean;
BEGIN
  -- Fixture reset (children first, so a re-run on a dirty database works).
  DELETE FROM public.team_badge_events
   WHERE team_id::text LIKE '00000000-0000-0000-0000-0000009d0e%';
  DELETE FROM public.matches WHERE id::text LIKE '00000000-0000-0000-0000-0000009d1%';
  DELETE FROM public.team_season_stats WHERE season_id IN (v_prior, v_season);
  DELETE FROM public.teams WHERE id::text LIKE '00000000-0000-0000-0000-0000009d0e%';
  DELETE FROM public.divisions WHERE id IN (v_div, v_div_weak, v_div_top, v_div_hid);
  DELETE FROM public.seasons WHERE id IN (v_prior, v_season);
  DELETE FROM public.profiles WHERE id = v_admin;
  DELETE FROM auth.users WHERE id = v_admin;

  INSERT INTO auth.users (id, email) VALUES (v_admin, 'delete-badges-admin@example.test');
  -- Seed the admin as the CI superuser without tripping the anti-escalation
  -- trigger that wants an existing admin caller.
  PERFORM set_config('session_replication_role', 'replica', true);
  INSERT INTO public.profiles (id, username, full_name, is_admin)
  VALUES (v_admin, 'deletebadgesadmin', 'Delete Badges Admin', true)
  ON CONFLICT (id) DO UPDATE SET is_admin = true;
  PERFORM set_config('session_replication_role', 'origin', true);

  -- The checks find "the active season" with LIMIT 1, so this fixture's season
  -- must be the only active one. The transaction is rolled back at the end.
  UPDATE public.seasons SET is_active = false WHERE is_active = true;
  INSERT INTO public.seasons (id, name, start_date, is_active, is_archived) VALUES
    (v_prior,  'Delete Badges Prior',  '2025-01-01', false, true),
    (v_season, 'Delete Badges Season', '2026-01-01', true,  false);
  INSERT INTO public.divisions (id, name, display_division, division_weight) VALUES
    (v_div,      'Delete Badges Middle',      'Delete Badges Middle',      0.50),
    (v_div_weak, 'Delete Badges Rec',         'Delete Badges Rec',         0.25),
    (v_div_top,  'Delete Badges Comp',        'Delete Badges Comp',        1.00),
    (v_div_hid,  'Hidden Delete Badges',      'Hidden Delete Badges',      0.60);
  INSERT INTO public.teams (id, name, division_id, wins, losses, game_wins, game_losses) VALUES
    (v_a,        'Delete Badges A',        v_div,      0, 0, 0, 0),
    (v_b,        'Delete Badges B',        v_div,      0, 0, 0, 0),
    (v_underdog, 'Delete Badges Underdog', v_div_weak, 0, 0, 0, 0),
    (v_titan,    'Delete Badges Titan',    v_div_top,  0, 0, 0, 0),
    (v_e,        'Delete Badges E',        v_div,      0, 0, 0, 0),
    (v_f,        'Delete Badges F',        v_div,      0, 0, 0, 0),
    (v_hidden,   'Delete Badges Dropout',  v_div_hid,  0, 0, 0, 0);

  -- Case 5 fixture: badge rows of the archived season. A champion badge, an
  -- active and a switched-off Broom Crew (team E plays for Broom Crew again
  -- below), and an old King Slayer (the underdog earns one again below).
  INSERT INTO public.team_badge_events (team_id, badge_type, season_id, awarded_at, metadata, is_active) VALUES
    (v_a,        'recreational_champion', v_prior, '2025-06-01 21:00+00', '{"placement": 1}',          true),
    (v_a,        'broom_crew',            v_prior, '2025-04-01 21:00+00', '{"consecutive_sweeps": 3}', true),
    (v_e,        'broom_crew',            v_prior, '2025-03-01 21:00+00', '{"consecutive_sweeps": 3}', false),
    (v_underdog, 'king_slayer',           v_prior, '2025-05-01 21:00+00', '{"career_score_gap": 30}',  true);

  -- King Slayer reads the career power score of closed seasons (0-1 scale):
  -- the underdog is 85 points under the titan.
  INSERT INTO public.team_season_stats (season_id, team_id, match_wins, match_losses,
                                        game_wins, game_losses, division_name,
                                        power_score, career_power_score, recorded_at) VALUES
    (v_prior, v_underdog, 1, 5,  3, 11, 'Delete Badges Rec',  0.10, 0.10, now()),
    (v_prior, v_titan,    9, 0, 18,  2, 'Delete Badges Comp', 0.95, 0.95, now());

  PERFORM auth.set_test_claims(v_admin);
  v_fp_before := pg_temp.mdb_archived_fingerprint();
  IF v_fp_before NOT LIKE '4:%' THEN
    RAISE EXCEPTION 'archived-season fixture not in place: %', v_fp_before;
  END IF;

  -- -------------------------------------------------------------------------
  -- Cases 2 and 4: the underdog beats the titan (85 career points above it)
  -- and earns King Slayer. The admin deletes the upset from the app, as a
  -- signed-in user (role authenticated). The badge must go.
  --
  -- This runs before any other delete on purpose. A database rebuilt from the
  -- repo (CI, this test) also has the statement-level trigger
  -- trigger_cleanup_orphaned_stats (20260108005302), which is NOT live
  -- (docs/audits/open-follow-ups.md, row c). On every match delete it drops
  -- the season stats rows above (no completed match of the archived season is
  -- left in public.matches), so a later King Slayer could not be earned here.
  -- -------------------------------------------------------------------------
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1009', v_underdog, v_titan, v_underdog, 2, 1, 9);
  PERFORM public.process_all_match_badges('00000000-0000-0000-0000-0000009d1009');
  IF NOT pg_temp.mdb_on(v_underdog, 'king_slayer') THEN
    RAISE EXCEPTION 'fixture: the upset did not give King Slayer';
  END IF;

  SET LOCAL ROLE authenticated;
  v_result := public.delete_match_with_stats_reversal('00000000-0000-0000-0000-0000009d1009');
  RESET ROLE;

  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM 18
     OR v_result->'badge_errors' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'case 4: as a signed-in admin the delete should run 18 checks with no error, got %', v_result;
  END IF;
  IF pg_temp.mdb_on(v_underdog, 'king_slayer') THEN
    RAISE EXCEPTION 'case 2: deleting the upset left King Slayer on -- result %', v_result;
  END IF;

  -- -------------------------------------------------------------------------
  -- Case 1: A beats B four times in a row. The 4th win gives A Hot Streak and
  -- B Cold Streak (threshold 4). Deleting the 4th match must take both away.
  -- -------------------------------------------------------------------------
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1001', v_a, v_b, v_a, 2, 0, 1);
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1002', v_a, v_b, v_a, 2, 1, 2);
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1003', v_b, v_a, v_a, 0, 2, 3);
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1004', v_a, v_b, v_a, 2, 1, 4);
  PERFORM public.process_all_match_badges('00000000-0000-0000-0000-0000009d1004');
  IF NOT pg_temp.mdb_on(v_a, 'hot_streak') OR NOT pg_temp.mdb_on(v_b, 'cold_streak') THEN
    RAISE EXCEPTION 'fixture: four straight wins did not give hot_streak / cold_streak';
  END IF;

  -- Case 3 reference: the rulebook on another match of the same two teams.
  v_ref := public.process_all_match_badges('00000000-0000-0000-0000-0000009d1003');

  v_result := public.delete_match_with_stats_reversal('00000000-0000-0000-0000-0000009d1004');
  IF (v_result->>'success') IS DISTINCT FROM 'true'
     OR (v_result->>'stats_reversed') IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'case 1: delete returned %', v_result;
  END IF;
  IF EXISTS (SELECT 1 FROM public.matches WHERE id = '00000000-0000-0000-0000-0000009d1004') THEN
    RAISE EXCEPTION 'case 1: the match was not deleted';
  END IF;
  IF pg_temp.mdb_on(v_a, 'hot_streak') THEN
    RAISE EXCEPTION 'case 1: deleting the 4th win left Hot Streak on the winner -- result %', v_result;
  END IF;
  IF pg_temp.mdb_on(v_b, 'cold_streak') THEN
    RAISE EXCEPTION 'case 1: deleting the 4th win left Cold Streak on the loser -- result %', v_result;
  END IF;

  -- Case 3: 9 checks for each of the 2 teams, no errors, and the same count
  -- as the rulebook. A mistyped name in the list would be trapped into an
  -- error entry, so this count is what catches it.
  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM 18 THEN
    RAISE EXCEPTION 'case 3: expected 18 badge checks, got % -- %', v_result->>'badge_checks_run', v_result;
  END IF;
  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM (v_ref->>'checks_run')::integer THEN
    RAISE EXCEPTION 'case 3: the delete ran % checks, process_all_match_badges ran %',
      v_result->>'badge_checks_run', v_ref->>'checks_run';
  END IF;
  IF v_result->'badge_errors' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'case 3: badge checks reported errors: %', v_result->'badge_errors';
  END IF;

  -- Case 3: an unplayed match never counted for a badge, so 0 checks.
  INSERT INTO public.matches (id, team1_id, team2_id, season_id, round_number, iscompleted, date, created_at)
  VALUES ('00000000-0000-0000-0000-0000009d1005', v_a, v_b, v_season, 5, false,
          '2026-03-06 19:00+00', '2026-03-06 19:00+00');
  v_result := public.delete_match_with_stats_reversal('00000000-0000-0000-0000-0000009d1005');
  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM 0
     OR v_result->'badge_errors' IS DISTINCT FROM '[]'::jsonb
     OR (v_result->>'stats_reversed') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'case 3: an unplayed match should run 0 checks, got %', v_result;
  END IF;

  -- Case 3: a tie (completed, no winner) re-runs the checks too.
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1006', v_a, v_b, NULL, 1, 1, 6);
  v_result := public.delete_match_with_stats_reversal('00000000-0000-0000-0000-0000009d1006');
  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM 18
     OR v_result->'badge_errors' IS DISTINCT FROM '[]'::jsonb
     OR (v_result->>'stats_reversed') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'case 3: deleting a tie should run 18 checks and reverse nothing, got %', v_result;
  END IF;

  -- Case 3: a game against a team that dropped out to Hidden still counted
  -- for the opponent, so deleting it re-checks both teams.
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1007', v_a, v_hidden, v_a, 2, 0, 7);
  v_result := public.delete_match_with_stats_reversal('00000000-0000-0000-0000-0000009d1007');
  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM 18
     OR v_result->'badge_errors' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'case 3: deleting a game against a Hidden team should run 18 checks, got %', v_result;
  END IF;

  -- Case 3: a completed match with one team missing checks the team it has.
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1008', v_a, NULL, v_a, 2, 0, 8);
  v_result := public.delete_match_with_stats_reversal('00000000-0000-0000-0000-0000009d1008');
  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM 9
     OR v_result->'badge_errors' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'case 3: a match with one team should run 9 checks, got %', v_result;
  END IF;

  -- Case 4: the delete builds no SQL at run time (20261217161809). Its badge
  -- checks are static calls, so no EXECUTE statement is left in the body.
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid = 'public.delete_match_with_stats_reversal(uuid)'::regprocedure
      AND p.prosrc ~* '\mEXECUTE\M'
  ) THEN
    RAISE EXCEPTION 'case 4: delete_match_with_stats_reversal still runs dynamic SQL (EXECUTE)';
  END IF;

  -- Case 4: a signed-in account with no profile row is refused. For it
  -- current_user_is_admin() returns NULL, which the old "IF NOT" check let in.
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1009', v_a, NULL, v_a, 2, 0, 9);
  PERFORM auth.set_test_claims('00000000-0000-0000-0000-0000009d0aff');
  v_refused := false;
  BEGIN
    PERFORM public.delete_match_with_stats_reversal('00000000-0000-0000-0000-0000009d1009');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM IS DISTINCT FROM 'Admin access required' THEN
      RAISE;
    END IF;
    v_refused := true;
  END;
  PERFORM auth.set_test_claims(v_admin);
  IF NOT v_refused
     OR NOT EXISTS (SELECT 1 FROM public.matches WHERE id = '00000000-0000-0000-0000-0000009d1009') THEN
    RAISE EXCEPTION 'case 4: an account with no profile could run the delete';
  END IF;
  DELETE FROM public.matches WHERE id = '00000000-0000-0000-0000-0000009d1009';

  -- Case 4: who may run what.
  IF has_function_privilege('anon', 'public.delete_match_with_stats_reversal(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'case 4: anon can run delete_match_with_stats_reversal';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.delete_match_with_stats_reversal(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'case 4: signed-in users cannot run delete_match_with_stats_reversal';
  END IF;
  FOREACH v_fn IN ARRAY ARRAY['award_broom_crew_badge', 'award_bully_badge', 'award_chaos_agent_badge',
                              'award_gatekeeper_badge', 'award_ice_cold_badge'] LOOP
    IF has_function_privilege('anon', format('public.%I(uuid)', v_fn), 'EXECUTE')
       OR has_function_privilege('authenticated', format('public.%I(uuid)', v_fn), 'EXECUTE') THEN
      RAISE EXCEPTION 'case 4: anon or signed-in users can run %', v_fn;
    END IF;
  END LOOP;
  -- Both functions stay SECURITY DEFINER with the pinned search path.
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid IN ('public.delete_match_with_stats_reversal(uuid)'::regprocedure,
                    'public.award_broom_crew_badge(uuid)'::regprocedure,
                    'public.award_bully_badge(uuid)'::regprocedure,
                    'public.award_chaos_agent_badge(uuid)'::regprocedure,
                    'public.award_gatekeeper_badge(uuid)'::regprocedure,
                    'public.award_ice_cold_badge(uuid)'::regprocedure)
      AND (NOT p.prosecdef
           OR p.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog, public']))
  THEN
    RAISE EXCEPTION 'case 4: a changed function lost SECURITY DEFINER or its search path';
  END IF;

  -- Case 5: the archived season's badge rows are exactly as they were.
  IF pg_temp.mdb_archived_fingerprint() IS DISTINCT FROM v_fp_before THEN
    RAISE EXCEPTION 'case 5: archived-season badge rows changed: % -> %',
      v_fp_before, pg_temp.mdb_archived_fingerprint();
  END IF;

  RAISE NOTICE 'match delete badges: cases 1-5 passed';
END;
$$;

-- ---------------------------------------------------------------------------
-- Block 2: Part 3. Broom Crew (three 2-0 sweeps in a row) is earned, lost,
-- and earned again in the same season, through play and through a delete.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_admin  uuid := '00000000-0000-0000-0000-0000009d0a01';
  v_season uuid := '00000000-0000-0000-0000-0000009d0b02';
  v_e      uuid := '00000000-0000-0000-0000-0000009d0e05';
  v_f      uuid := '00000000-0000-0000-0000-0000009d0e06';
  v_fp_before text;
  v_result jsonb;
  v_rows   integer;
  v_meta   jsonb;
  v_fn     text;
  v_drift  text;
BEGIN
  PERFORM auth.set_test_claims(v_admin);
  v_fp_before := pg_temp.mdb_archived_fingerprint();

  -- Three sweeps: Broom Crew on.
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1011', v_e, v_f, v_e, 2, 0, 11);
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1012', v_f, v_e, v_e, 0, 2, 12);
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1013', v_e, v_f, v_e, 2, 0, 13);
  PERFORM public.process_all_match_badges('00000000-0000-0000-0000-0000009d1013');
  IF NOT pg_temp.mdb_on(v_e, 'broom_crew') THEN
    RAISE EXCEPTION 'fixture: three sweeps did not give Broom Crew';
  END IF;

  -- A loss: Broom Crew off (the row stays, switched off).
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1014', v_e, v_f, v_f, 1, 2, 14);
  PERFORM public.process_all_match_badges('00000000-0000-0000-0000-0000009d1014');
  IF pg_temp.mdb_on(v_e, 'broom_crew') THEN
    RAISE EXCEPTION 'fixture: a loss did not switch Broom Crew off';
  END IF;

  -- Three more sweeps: Broom Crew must come back. Before 20261211120100 the
  -- plain INSERT hit the switched-off row's unique key (23505), the error was
  -- trapped, and the badge stayed off all season.
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1015', v_e, v_f, v_e, 2, 0, 15);
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1016', v_e, v_f, v_e, 2, 0, 16);
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1017', v_f, v_e, v_e, 0, 2, 17);
  v_result := public.process_all_match_badges('00000000-0000-0000-0000-0000009d1017');
  IF v_result->'errors' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'part 3: earning Broom Crew again reported errors: %', v_result->'errors';
  END IF;
  IF NOT pg_temp.mdb_on(v_e, 'broom_crew') THEN
    RAISE EXCEPTION 'part 3: Broom Crew was not given back after three new sweeps';
  END IF;
  SELECT count(*) INTO v_rows FROM public.team_badge_events
   WHERE team_id = v_e AND badge_type = 'broom_crew' AND season_id = v_season;
  IF v_rows IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'part 3: expected one Broom Crew row for the season, found %', v_rows;
  END IF;

  -- A new loss switches it off again. Deleting that loss (it was entered by
  -- mistake) must give the badge back: the last three are sweeps again.
  PERFORM pg_temp.mdb_match('00000000-0000-0000-0000-0000009d1018', v_e, v_f, v_f, 0, 2, 18);
  PERFORM public.process_all_match_badges('00000000-0000-0000-0000-0000009d1018');
  IF pg_temp.mdb_on(v_e, 'broom_crew') THEN
    RAISE EXCEPTION 'fixture: the second loss did not switch Broom Crew off';
  END IF;

  v_result := public.delete_match_with_stats_reversal('00000000-0000-0000-0000-0000009d1018');
  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM 18
     OR v_result->'badge_errors' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'part 3: deleting the loss should run 18 checks with no error, got %', v_result;
  END IF;
  IF NOT pg_temp.mdb_on(v_e, 'broom_crew') THEN
    RAISE EXCEPTION 'part 3: deleting the loss that broke Broom Crew did not give it back -- %', v_result;
  END IF;
  SELECT count(*), max(metadata::text)::jsonb INTO v_rows, v_meta FROM public.team_badge_events
   WHERE team_id = v_e AND badge_type = 'broom_crew' AND season_id = v_season;
  IF v_rows IS DISTINCT FROM 1 OR v_meta IS DISTINCT FROM '{"consecutive_sweeps": 3}'::jsonb THEN
    RAISE EXCEPTION 'part 3: expected one Broom Crew row with 3 sweeps, found % row(s), metadata %', v_rows, v_meta;
  END IF;

  -- All five changed checks carry the re-award clause (guards copy drift).
  FOREACH v_fn IN ARRAY ARRAY['award_broom_crew_badge', 'award_bully_badge', 'award_chaos_agent_badge',
                              'award_gatekeeper_badge', 'award_ice_cold_badge'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc
      WHERE oid = format('public.%I(uuid)', v_fn)::regprocedure
        AND prosrc LIKE '%ON CONFLICT (team_id, badge_type, season_id) DO UPDATE%'
        AND prosrc LIKE '%SET is_active = true, awarded_at = now(), metadata = EXCLUDED.metadata;%')
    THEN
      RAISE EXCEPTION 'part 3: % has no re-award (ON CONFLICT) clause', v_fn;
    END IF;
  END LOOP;

  -- The 6 bodies are exactly the ones docs/OPERATIONS.md section 6k, step 4,
  -- names (md5 of the text between the $function$ markers). Doug's post-check
  -- on production compares against these values, so a later change to any of
  -- these functions must update section 6k and this list together.
  SELECT string_agg(format('%s: %s, expected %s', e.sig, md5(p.prosrc), e.md5), '; ')
    INTO v_drift
  FROM (VALUES
    ('public.delete_match_with_stats_reversal(uuid)', '07b48f7533b81483f44b8f05421544af'),
    ('public.award_broom_crew_badge(uuid)',           'cfa4fe7509cfb801a2b744923554c833'),
    ('public.award_bully_badge(uuid)',                '0561818ea026591a2c0d0b78a32c3e1c'),
    ('public.award_chaos_agent_badge(uuid)',          '089174c1531295dafea10270f1283b1a'),
    ('public.award_gatekeeper_badge(uuid)',           'ad976b93801c3288f2a65f68bad52d69'),
    ('public.award_ice_cold_badge(uuid)',             '8c1cb0e47162d683944e6eec349402bd')
  ) AS e(sig, md5)
  LEFT JOIN pg_proc p ON p.oid = to_regprocedure(e.sig)
  WHERE md5(p.prosrc) IS DISTINCT FROM e.md5;
  IF v_drift IS NOT NULL THEN
    RAISE EXCEPTION 'a function body differs from docs/OPERATIONS.md 6k step 4: %', v_drift;
  END IF;

  -- Case 5 again: nothing here touched the archived season (team E's old,
  -- switched-off Broom Crew stays off).
  IF pg_temp.mdb_archived_fingerprint() IS DISTINCT FROM v_fp_before THEN
    RAISE EXCEPTION 'case 5: archived-season badge rows changed in part 3: % -> %',
      v_fp_before, pg_temp.mdb_archived_fingerprint();
  END IF;

  RAISE NOTICE 'match delete badges: part 3 (earn again) passed';
END;
$$;

-- ---------------------------------------------------------------------------
-- Block 3 (LAST): case 6. A failing check must not undo the delete or the
-- counter reversal, and must show in badge_errors. The broken award_bully_badge
-- stays until the ROLLBACK below, so no case may run after this block.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_admin  uuid := '00000000-0000-0000-0000-0000009d0a01';
  v_e      uuid := '00000000-0000-0000-0000-0000009d0e05';
  v_f      uuid := '00000000-0000-0000-0000-0000009d0e06';
  v_match  uuid := '00000000-0000-0000-0000-0000009d1019';
  v_result jsonb;
  v_team   record;
BEGIN
  PERFORM auth.set_test_claims(v_admin);

  CREATE OR REPLACE FUNCTION public.award_bully_badge(p_team_id uuid)
  RETURNS jsonb LANGUAGE plpgsql AS $broken$
  BEGIN RAISE EXCEPTION 'simulated badge failure'; END;
  $broken$;

  -- E sweeps F. Counters set by hand, as the score path would have left them.
  PERFORM pg_temp.mdb_match(v_match, v_e, v_f, v_e, 2, 0, 19);
  UPDATE public.teams SET wins = 10, losses = 2, game_wins = 20, game_losses = 6 WHERE id = v_e;
  UPDATE public.teams SET wins = 3,  losses = 9, game_wins = 8,  game_losses = 19 WHERE id = v_f;

  v_result := public.delete_match_with_stats_reversal(v_match);

  IF (v_result->>'success') IS DISTINCT FROM 'true'
     OR (v_result->>'stats_reversed') IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'case 6: delete returned %', v_result;
  END IF;
  IF EXISTS (SELECT 1 FROM public.matches WHERE id = v_match) THEN
    RAISE EXCEPTION 'case 6: a failing badge check undid the delete';
  END IF;
  SELECT wins, losses, game_wins, game_losses INTO v_team FROM public.teams WHERE id = v_e;
  IF (v_team.wins, v_team.losses, v_team.game_wins, v_team.game_losses) IS DISTINCT FROM (9, 2, 18, 6) THEN
    RAISE EXCEPTION 'case 6: winner counters not reversed: %', v_team;
  END IF;
  SELECT wins, losses, game_wins, game_losses INTO v_team FROM public.teams WHERE id = v_f;
  IF (v_team.wins, v_team.losses, v_team.game_wins, v_team.game_losses) IS DISTINCT FROM (3, 8, 8, 17) THEN
    RAISE EXCEPTION 'case 6: loser counters not reversed: %', v_team;
  END IF;
  -- One broken check, once per team: 18 - 2 = 16, and 2 errors that name it.
  IF (v_result->>'badge_checks_run')::integer IS DISTINCT FROM 16 THEN
    RAISE EXCEPTION 'case 6: expected 16 checks with one broken, got % -- %', v_result->>'badge_checks_run', v_result;
  END IF;
  IF jsonb_array_length(v_result->'badge_errors') IS DISTINCT FROM 2
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_result->'badge_errors') e
                WHERE e->>'check' IS DISTINCT FROM 'award_bully_badge'
                   OR e->>'message' IS DISTINCT FROM 'simulated badge failure')
     OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_result->'badge_errors') e
                    WHERE e->>'team_id' = v_e::text)
     OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_result->'badge_errors') e
                    WHERE e->>'team_id' = v_f::text) THEN
    RAISE EXCEPTION 'case 6: expected 2 award_bully_badge errors, one per team, got %', v_result->'badge_errors';
  END IF;

  RAISE NOTICE 'match delete badges: case 6 (a failing check is reported) passed';
END;
$$;

ROLLBACK;
