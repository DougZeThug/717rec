-- An admin confirms each live result before it counts (Doug, 2026-12-24).
-- A team types its own rounds, so it must not also make them official.
--
-- 1. finalize_live_match: admins only. Approved members still score the match,
--    end games and reopen the last game. The rest of the function is unchanged.
-- 2. Player season stats read confirmed matches only. They used to count every
--    saved round at once, confirmed or not. No stored row changes.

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
  -- A team scores its own match, so its result waits for an admin (Doug,
  -- 2026-12-24). IS NOT TRUE, not NOT: see docs/RLS_NOTES.md.
  IF public.current_user_is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Your games are saved. An admin must confirm this result before standings count it.'
      USING HINT = 'user-visible';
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
  -- as approve_match_result (20260921140000).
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

CREATE OR REPLACE VIEW public.v_player_match_stats
WITH (security_invoker = on) AS
WITH sides AS (
  SELECT mr.match_id,
         mr.team1_thrower_id AS player_id,
         mr.team1_score AS points_for,
         mr.team2_score AS points_against,
         CASE WHEN mr.winner_team = 1 THEN mr.net_points ELSE 0 END AS net_won,
         CASE WHEN mr.winner_team = 1 THEN 1 ELSE 0 END AS rounds_won,
         mr.team1_bags_in AS bags_in,
         mr.team1_bags_on AS bags_on,
         mr.team1_bags_off AS bags_off,
         CASE WHEN mr.team1_bags_in = 4 THEN 1 ELSE 0 END AS four_baggers
  FROM public.match_rounds mr
  WHERE mr.team1_thrower_id IS NOT NULL
  UNION ALL
  SELECT mr.match_id,
         mr.team2_thrower_id,
         mr.team2_score,
         mr.team1_score,
         CASE WHEN mr.winner_team = 2 THEN mr.net_points ELSE 0 END,
         CASE WHEN mr.winner_team = 2 THEN 1 ELSE 0 END,
         mr.team2_bags_in,
         mr.team2_bags_on,
         mr.team2_bags_off,
         CASE WHEN mr.team2_bags_in = 4 THEN 1 ELSE 0 END
  FROM public.match_rounds mr
  WHERE mr.team2_thrower_id IS NOT NULL
)
SELECT s.match_id,
       s.player_id,
       tp.team_id,
       tp.display_name,
       m.season_id,
       count(*)::integer AS rounds_thrown,
       sum(s.rounds_won)::integer AS rounds_won,
       sum(s.points_for)::integer AS points_for,
       sum(s.points_against)::integer AS points_against,
       sum(s.net_won)::integer AS net_points_won,
       sum(s.bags_in)::integer AS bags_in,
       sum(s.bags_on)::integer AS bags_on,
       sum(s.bags_off)::integer AS bags_off,
       sum(s.four_baggers)::integer AS four_baggers
FROM sides s
JOIN public.team_players tp ON tp.id = s.player_id
JOIN public.matches m ON m.id = s.match_id AND m.iscompleted = true
GROUP BY s.match_id, s.player_id, tp.team_id, tp.display_name, m.season_id;

CREATE OR REPLACE VIEW public.v_player_season_stats
WITH (security_invoker = on) AS
WITH round_stats AS (
  SELECT season_id,
         player_id,
         team_id,
         display_name,
         count(DISTINCT match_id)::integer AS matches_with_rounds,
         sum(rounds_thrown)::integer AS rounds_thrown,
         sum(rounds_won)::integer AS rounds_won,
         sum(points_for)::integer AS points_for,
         sum(points_against)::integer AS points_against,
         sum(net_points_won)::integer AS net_points_won,
         sum(bags_in)::integer AS bags_in,
         sum(bags_on)::integer AS bags_on,
         sum(bags_off)::integer AS bags_off,
         sum(four_baggers)::integer AS four_baggers
  FROM public.v_player_match_stats
  GROUP BY season_id, player_id, team_id, display_name
),
game_results AS (
  SELECT m.season_id,
         gp.player_id,
         count(*) FILTER (WHERE g.winner_team_id = gp.team_id)::integer AS game_wins,
         count(*) FILTER (
           WHERE g.winner_team_id IS NOT NULL AND g.winner_team_id <> gp.team_id
         )::integer AS game_losses
  FROM public.game_players gp
  JOIN public.games g ON g.id = gp.game_id AND g.status = 'completed'
  JOIN public.matches m ON m.id = g.match_id AND m.iscompleted = true
  GROUP BY m.season_id, gp.player_id
),
match_results AS (
  SELECT m.season_id,
         gp.player_id,
         count(DISTINCT m.id) FILTER (WHERE m.winner_id = gp.team_id)::integer AS match_wins,
         count(DISTINCT m.id) FILTER (
           WHERE m.winner_id IS NOT NULL AND m.winner_id <> gp.team_id
         )::integer AS match_losses
  FROM public.game_players gp
  JOIN public.games g ON g.id = gp.game_id
  JOIN public.matches m ON m.id = g.match_id AND m.iscompleted = true
  GROUP BY m.season_id, gp.player_id
)
SELECT rs.season_id,
       rs.player_id,
       rs.team_id,
       rs.display_name,
       rs.matches_with_rounds,
       rs.rounds_thrown,
       rs.rounds_won,
       rs.points_for,
       rs.points_against,
       rs.net_points_won,
       rs.bags_in,
       rs.bags_on,
       rs.bags_off,
       rs.four_baggers,
       COALESCE(gr.game_wins, 0) AS game_wins,
       COALESCE(gr.game_losses, 0) AS game_losses,
       COALESCE(mres.match_wins, 0) AS match_wins,
       COALESCE(mres.match_losses, 0) AS match_losses
FROM round_stats rs
LEFT JOIN game_results gr
  ON gr.player_id = rs.player_id
 AND (gr.season_id = rs.season_id OR (gr.season_id IS NULL AND rs.season_id IS NULL))
LEFT JOIN match_results mres
  ON mres.player_id = rs.player_id
 AND (mres.season_id = rs.season_id OR (mres.season_id IS NULL AND rs.season_id IS NULL));