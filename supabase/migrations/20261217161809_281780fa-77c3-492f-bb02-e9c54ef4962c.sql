-- delete_match_with_stats_reversal: no dynamic SQL, and an admin check that
-- fails closed.
--
-- Security finding (definer function that runs EXECUTE on SQL built at run
-- time, callable by authenticated). Two changes to the 20261211120000 body:
--
--   1. The badge loop no longer runs EXECUTE format('SELECT public.%I($1)').
--      A static CASE calls each of the 9 checks by name. The list, the order,
--      the per-check trap and the returned JSON are the same.
--   2. The admin check is now "IS NOT TRUE". current_user_is_admin() returns
--      NULL (no row) for an account with no profile, and "IF NOT NULL" does
--      not raise, so such an account passed the old check.
--
-- What does not change: the signature, the return type, SECURITY DEFINER, the
-- search path, the grants (authenticated + service_role; the admin Scores
-- screen calls it), the stats reversal, any badge rule.
--
-- Revert: add a new migration that runs the CREATE OR REPLACE from
-- 20261211120000 again.

CREATE OR REPLACE FUNCTION public.delete_match_with_stats_reversal(p_match_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  -- Same list as process_all_match_badges (the master list). Change both
  -- together, and add the new name to the CASE below.
  c_badge_checks constant text[] := ARRAY[
    'award_streak_badges',
    'award_ice_cold_badge',
    'award_broom_crew_badge',
    'award_gatekeeper_badge',
    'award_chaos_agent_badge',
    'award_bully_badge',
    'award_clutch_performer_badge',
    'award_consistent_performer_badge',
    'recompute_kingslayer_badge'
  ];
  v_match record;
  v_winner_game_wins integer := 0;
  v_loser_game_wins integer := 0;
  v_deleted integer;
  v_team uuid;
  v_fn text;
  v_badge_checks_run integer := 0;
  v_badge_errors jsonb := '[]'::jsonb;
  v_sqlstate text;
  v_message text;
BEGIN
  -- Require admin. IS NOT TRUE also refuses an account with no profile row.
  IF public.current_user_is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  -- Lock and read the match row
  SELECT id, team1_id, team2_id, winner_id, loser_id,
         team1_game_wins, team2_game_wins, iscompleted
    INTO v_match
  FROM public.matches
  WHERE id = p_match_id
  FOR UPDATE;

  IF v_match.id IS NULL THEN
    RAISE EXCEPTION 'Match not found: %', p_match_id;
  END IF;

  -- Delete the match
  DELETE FROM public.matches WHERE id = p_match_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 1 THEN
    RAISE EXCEPTION 'Expected to delete 1 match but deleted % rows', v_deleted;
  END IF;

  -- Reverse team stats only for completed matches with winner/loser
  IF v_match.iscompleted = true
     AND v_match.winner_id IS NOT NULL
     AND v_match.loser_id IS NOT NULL THEN

    IF v_match.winner_id = v_match.team1_id THEN
      v_winner_game_wins := COALESCE(v_match.team1_game_wins, 0);
      v_loser_game_wins  := COALESCE(v_match.team2_game_wins, 0);
    ELSE
      v_winner_game_wins := COALESCE(v_match.team2_game_wins, 0);
      v_loser_game_wins  := COALESCE(v_match.team1_game_wins, 0);
    END IF;

    UPDATE public.teams
    SET
      wins        = GREATEST(0, COALESCE(wins, 0) - 1),
      game_wins   = GREATEST(0, COALESCE(game_wins, 0) - v_winner_game_wins),
      game_losses = GREATEST(0, COALESCE(game_losses, 0) - v_loser_game_wins)
    WHERE id = v_match.winner_id;

    UPDATE public.teams
    SET
      losses      = GREATEST(0, COALESCE(losses, 0) - 1),
      game_wins   = GREATEST(0, COALESCE(game_wins, 0) - v_loser_game_wins),
      game_losses = GREATEST(0, COALESCE(game_losses, 0) - v_winner_game_wins)
    WHERE id = v_match.loser_id;
  END IF;

  -- Refresh season stats
  PERFORM public.upsert_team_season_stats();

  -- Re-check the match badges of both teams. Only a completed match (a tie
  -- too) ever counted for a badge. The checks read each team's history, which
  -- no longer holds this match. A failing check is trapped and reported, so it
  -- never undoes the delete.
  IF v_match.iscompleted = true THEN
    FOREACH v_team IN ARRAY ARRAY[v_match.team1_id, v_match.team2_id] LOOP
      CONTINUE WHEN v_team IS NULL;
      FOREACH v_fn IN ARRAY c_badge_checks LOOP
        BEGIN
          -- Static calls only: no SQL is built at run time. A name with no
          -- branch raises case_not_found, which the trap below reports.
          CASE v_fn
            WHEN 'award_streak_badges' THEN
              PERFORM public.award_streak_badges(v_team);
            WHEN 'award_ice_cold_badge' THEN
              PERFORM public.award_ice_cold_badge(v_team);
            WHEN 'award_broom_crew_badge' THEN
              PERFORM public.award_broom_crew_badge(v_team);
            WHEN 'award_gatekeeper_badge' THEN
              PERFORM public.award_gatekeeper_badge(v_team);
            WHEN 'award_chaos_agent_badge' THEN
              PERFORM public.award_chaos_agent_badge(v_team);
            WHEN 'award_bully_badge' THEN
              PERFORM public.award_bully_badge(v_team);
            WHEN 'award_clutch_performer_badge' THEN
              PERFORM public.award_clutch_performer_badge(v_team);
            WHEN 'award_consistent_performer_badge' THEN
              PERFORM public.award_consistent_performer_badge(v_team);
            WHEN 'recompute_kingslayer_badge' THEN
              PERFORM public.recompute_kingslayer_badge(v_team);
          END CASE;
          v_badge_checks_run := v_badge_checks_run + 1;
        EXCEPTION WHEN OTHERS THEN
          GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE, v_message = MESSAGE_TEXT;
          v_badge_errors := v_badge_errors || jsonb_build_object(
            'check', v_fn, 'team_id', v_team, 'sqlstate', v_sqlstate, 'message', v_message);
        END;
      END LOOP;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'match_id', p_match_id,
    'stats_reversed', (v_match.iscompleted = true
                       AND v_match.winner_id IS NOT NULL
                       AND v_match.loser_id IS NOT NULL),
    'badge_checks_run', v_badge_checks_run,
    'badge_errors', v_badge_errors
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_match_with_stats_reversal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_match_with_stats_reversal(uuid) TO authenticated, service_role;