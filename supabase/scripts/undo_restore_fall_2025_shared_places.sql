-- Undo of restore_fall_2025_shared_places.sql: the eight places as the History editor saved them.
--
-- NOT A MIGRATION. See docs/OPERATIONS.md section 6m, step 6.
-- It changes nothing unless all eight restored places are found.

BEGIN;

DO $$
DECLARE
  v_done integer;
  v_before text;
  v_after text;
BEGIN
  SELECT md5(string_agg((to_jsonb(x) - 'playoff_rank')::text, '|' ORDER BY x.season_id, x.team_id))
  INTO v_before FROM public.team_season_stats x;

  UPDATE public.team_season_stats tss
  SET playoff_rank = v.new_place
  FROM (VALUES
    ('Fall 2025', 'Came from Dicks', 5::integer, 9::integer),
    ('Fall 2025', 'Pepperoni Cheesers', 5::integer, 10::integer),
    ('Fall 2025', '3 Amigos', 7::integer, 5::integer),
    ('Fall 2025', 'Hole Burners', 7::integer, 6::integer),
    ('Fall 2025', 'Seize the Maize', 9::integer, 7::integer),
    ('Fall 2025', 'Bag Babies', 9::integer, 8::integer),
    ('Fall 2025', 'On a Mission', 5::integer, 6::integer),
    ('Fall 2025', 'Double Trouble', 7::integer, 8::integer)
  ) AS v(season, team, old_place, new_place)
  JOIN public.seasons s ON s.name = v.season AND s.is_archived
  JOIN public.teams t ON t.name = v.team
  WHERE tss.season_id = s.id AND tss.team_id = t.id
    AND tss.playoff_rank IS NOT DISTINCT FROM v.old_place;
  GET DIAGNOSTICS v_done = ROW_COUNT;

  IF v_done <> 8 THEN
    RAISE EXCEPTION 'STOP: found % rows, expected 8. Nothing was changed.', v_done;
  END IF;

  SELECT md5(string_agg((to_jsonb(x) - 'playoff_rank')::text, '|' ORDER BY x.season_id, x.team_id))
  INTO v_after FROM public.team_season_stats x;
  IF v_after IS DISTINCT FROM v_before THEN
    RAISE EXCEPTION 'STOP: another column changed. Nothing was changed.';
  END IF;
END;
$$;

COMMIT;
