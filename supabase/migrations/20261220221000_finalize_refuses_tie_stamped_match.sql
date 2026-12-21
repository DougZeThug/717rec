-- finalize_live_match: refuse a winner on a match recorded as a tie.
--
-- 20260921140000 made a winner and a confirmed-tie stamp mutually exclusive.
-- It hardened approve_match_result and confirmMatchTie, but not this function,
-- which also writes a winner. A match can be open (iscompleted false, no
-- winner) and still carry tie_confirmed_at: confirmMatchTie guards only on
-- winner_id IS NULL, so a tie confirmed from a stale list after the match
-- was reopened lands on an open match. finalize then passed
-- its guards and wrote a decisive win next to the tie stamp. Standings,
-- streaks, records and badges counted that win, and the stamp then blocked
-- every later approve_match_result correction.
--
-- The fix copies approve_match_result: read metadata, refuse a tie-stamped
-- match with a user-visible message, and repeat the condition in the
-- UPDATE's own WHERE clause.
--
-- Everything else is unchanged from 20260830152314: the auth gate, the team
-- checks, the game count, the counter updates, the season-stats refresh and
-- the badge processing. CREATE OR REPLACE keeps the existing grants, so the
-- REVOKE from anon in 20261003192751 still holds.
CREATE OR REPLACE FUNCTION public.finalize_live_match(p_match_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_match record;
  v_t1_wins integer;
  v_t2_wins integer;
  v_winner uuid;
  v_loser uuid;
  v_winner_gw integer;
  v_loser_gw integer;
  v_rows integer;
BEGIN
  IF NOT (
    public.current_user_is_admin() OR EXISTS (
      SELECT 1
      FROM public.matches m
      JOIN public.team_memberships tm
        ON tm.team_id IN (m.team1_id, m.team2_id)
      WHERE m.id = p_match_id
        AND tm.user_id = (SELECT auth.uid())
        AND tm.is_approved = true
    )
  ) THEN
    RAISE EXCEPTION 'Not authorized to finalize this match' USING HINT = 'user-visible';
  END IF;

  SELECT id, team1_id, team2_id, winner_id, iscompleted, metadata
  INTO v_match
  FROM public.matches
  WHERE id = p_match_id
  FOR UPDATE;

  IF v_match.id IS NULL THEN
    RAISE EXCEPTION 'Match not found: %', p_match_id;
  END IF;

  IF v_match.team1_id IS NULL OR v_match.team2_id IS NULL THEN
    RAISE EXCEPTION 'Match is missing team assignments' USING HINT = 'user-visible';
  END IF;

  IF v_match.winner_id IS NOT NULL OR COALESCE(v_match.iscompleted, false) THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'already_completed');
  END IF;

  -- A match an admin recorded as a tie must not also get a winner. Same rule
  -- as approve_match_result (20260921140000). The scorer here may not be an
  -- admin, so the message sends them to one.
  IF v_match.metadata->>'tie_confirmed_at' IS NOT NULL THEN
    RAISE EXCEPTION 'This match is already recorded as a tie, so the result was not saved. Ask an admin to check it.'
      USING HINT = 'user-visible';
  END IF;

  SELECT
    count(*) FILTER (WHERE winner_team_id = v_match.team1_id),
    count(*) FILTER (WHERE winner_team_id = v_match.team2_id)
  INTO v_t1_wins, v_t2_wins
  FROM public.games
  WHERE match_id = p_match_id AND status = 'completed';

  IF GREATEST(v_t1_wins, v_t2_wins) < 2 THEN
    RAISE EXCEPTION 'Match is not decided yet (game wins: % - %)', v_t1_wins, v_t2_wins USING HINT = 'user-visible';
  END IF;

  IF v_t1_wins > v_t2_wins THEN
    v_winner := v_match.team1_id; v_loser := v_match.team2_id;
    v_winner_gw := v_t1_wins;     v_loser_gw := v_t2_wins;
  ELSE
    v_winner := v_match.team2_id; v_loser := v_match.team1_id;
    v_winner_gw := v_t2_wins;     v_loser_gw := v_t1_wins;
  END IF;

  UPDATE public.matches
  SET team1_score = CASE WHEN v_winner = team1_id THEN 1 ELSE 0 END,
      team2_score = CASE WHEN v_winner = team2_id THEN 1 ELSE 0 END,
      team1_game_wins = v_t1_wins,
      team2_game_wins = v_t2_wins,
      winner_id = v_winner,
      loser_id = v_loser,
      iscompleted = true
  WHERE id = p_match_id
    AND winner_id IS NULL
    AND metadata->>'tie_confirmed_at' IS NULL;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'already_completed');
  END IF;

  UPDATE public.teams
  SET wins = COALESCE(wins, 0) + 1,
      game_wins = COALESCE(game_wins, 0) + v_winner_gw,
      game_losses = COALESCE(game_losses, 0) + v_loser_gw
  WHERE id = v_winner;

  UPDATE public.teams
  SET losses = COALESCE(losses, 0) + 1,
      game_wins = COALESCE(game_wins, 0) + v_loser_gw,
      game_losses = COALESCE(game_losses, 0) + v_winner_gw
  WHERE id = v_loser;

  PERFORM public.upsert_team_season_stats();
  -- B-32: award badges in the same transaction as the result.
  PERFORM public.process_all_match_badges(p_match_id);

  RETURN jsonb_build_object(
    'applied', true,
    'winner_id', v_winner,
    'team1_game_wins', v_t1_wins,
    'team2_game_wins', v_t2_wins
  );
END;
$function$;
