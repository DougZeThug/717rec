-- Put back the shared places of eight Fall 2025 teams.
--
-- NOT A MIGRATION. See docs/OPERATIONS.md section 6m, step 6.
-- A save in the History editor on 2026-12-26 (11:23 AM Eastern) numbered two divisions
-- 1, 2, 3 ... and split every shared place. The bracket matches are the source of truth.
-- It ran on the live database on 2026-12-26, after Doug's yes. A second run stops by
-- itself. It changes nothing unless all eight old places are found.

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
    ('Fall 2025', 'Came from Dicks', 9::integer, 5::integer),
    ('Fall 2025', 'Pepperoni Cheesers', 10::integer, 5::integer),
    ('Fall 2025', '3 Amigos', 5::integer, 7::integer),
    ('Fall 2025', 'Hole Burners', 6::integer, 7::integer),
    ('Fall 2025', 'Seize the Maize', 7::integer, 9::integer),
    ('Fall 2025', 'Bag Babies', 8::integer, 9::integer),
    ('Fall 2025', 'On a Mission', 6::integer, 5::integer),
    ('Fall 2025', 'Double Trouble', 8::integer, 7::integer)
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
