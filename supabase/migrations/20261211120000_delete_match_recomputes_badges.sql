-- Deleting a match re-checks the match badges of both teams.
--
-- Before this, delete_match_with_stats_reversal (latest body 20260608142313)
-- reversed the team counters and refreshed season stats, but ran no badge
-- check. Every other result path (finish, approve, edit, tie, reopen) runs the
-- 9 checks for both teams through process_all_match_badges (20260828153652).
-- So after a delete, a badge the deleted match gave (Hot Streak, King Slayer,
-- ...) or took away stayed wrong until each team played again.
--
-- process_all_match_badges(p_match_id) cannot be called here: it reads the
-- match row, which is gone after the DELETE, and returns match_not_found. So
-- this function keeps the team ids it already read (v_match) and runs the same
-- 9 checks itself, with the same per-check trap: a failing check is reported
-- in badge_errors and never undoes the delete or the counter reversal.
--
-- What changes:
--   * The body below is the 20260608142313 body, unchanged, plus the badge
--     loop after upsert_team_season_stats() and two new keys in the returned
--     JSON (badge_checks_run, badge_errors). The client ignores the return
--     value (MatchWriteService.ts), so no app change is needed.
--   * The checks run only when the deleted match was completed (a tie too). An
--     unplayed match never counted for any badge, so it runs 0 checks.
--   * Not a trigger on purpose: archiving a season deletes matches too, and
--     that path must not re-check badges.
-- What does not change: no badge rule, no scoring, the signature, the return
-- type, SECURITY DEFINER, the search path, the admin check, the grants.
-- Placement badges and Cool Fun Team are never touched. The checks write only
-- active-season rows (the streak check also switches off old hot/cold streak
-- rows, as every score save already does).
--
-- Revert: migrations are append-only. Add a new migration that runs the
-- CREATE OR REPLACE from 20260608142313 (lines 1-76) again. On production,
-- paste the definitions saved in docs/OPERATIONS.md section 6k, step 1.

CREATE OR REPLACE FUNCTION public.delete_match_with_stats_reversal(p_match_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  -- Same list as process_all_match_badges (the master list). Change both together.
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
  -- Require admin
  IF NOT public.current_user_is_admin() THEN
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
          EXECUTE format('SELECT public.%I($1)', v_fn) USING v_team;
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

-- Same grants as today: 20260608142313 (authenticated), 20261003192751 (anon
-- revoked), 20261003192832 (PUBLIC revoked). CREATE OR REPLACE keeps them;
-- this restates them so the file stands on its own.
REVOKE ALL ON FUNCTION public.delete_match_with_stats_reversal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_match_with_stats_reversal(uuid) TO authenticated;
