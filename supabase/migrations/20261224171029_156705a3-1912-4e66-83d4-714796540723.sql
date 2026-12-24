-- admin_revert_power_score_weights(): refuse an account with no profiles row.
--
-- current_user_is_admin() returns NULL (not false) when the caller has no
-- profiles row, and IF NOT NULL does not raise. Such an account could restore
-- the previous weights and rescore every season. "IS NOT TRUE" fails closed.
--
-- Only the guard changes. The rest of the body, the signature, SECURITY
-- DEFINER and search_path match 20260820183328. CREATE OR REPLACE keeps the
-- existing grants (authenticated, service_role).
CREATE OR REPLACE FUNCTION public.admin_revert_power_score_weights()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_catalog', 'public'
AS $fn$
DECLARE
  v_previous public.power_score_weight_history%ROWTYPE;
  v_rows bigint;
BEGIN
  IF public.current_user_is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('power_score_weights'));

  SELECT * INTO v_previous
  FROM public.power_score_weight_history
  ORDER BY id DESC
  OFFSET 1 LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'nothing_to_revert');
  END IF;

  INSERT INTO public.power_score_weight_history
    (win_weight, sos_weight, game_weight, applied_by, note)
  VALUES (
    v_previous.win_weight, v_previous.sos_weight, v_previous.game_weight,
    auth.uid(),
    format('revert to the weights applied %s', v_previous.applied_at::date)
  );

  PERFORM public.power_score_weights_regenerate(
    v_previous.win_weight, v_previous.sos_weight, v_previous.game_weight);
  PERFORM public.upsert_team_season_stats(true);

  SELECT count(*) INTO v_rows FROM public.team_season_stats;

  RETURN jsonb_build_object(
    'status', 'reverted',
    'win_weight', v_previous.win_weight,
    'sos_weight', v_previous.sos_weight,
    'game_weight', v_previous.game_weight,
    'season_rows', v_rows
  );
END;
$fn$;