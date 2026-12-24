-- Make 12 season places match the bracket (the brackets are the source of truth).
--
-- NOT A MIGRATION. See docs/OPERATIONS.md section 6m.
-- An equal statement ran on the live database on 2026-12-24. A second run stops by
-- itself. Each row names the old and the new place. It changes nothing unless all
-- 12 old places are found.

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
    ('Fall 2025', 'Miracle @ Marion', 6::integer, 4::integer),
    ('Fall 2025', 'The Beards', 4::integer, 5::integer),
    ('Fall 2025', 'Zoo Pals', 8::integer, 7::integer),
    ('Winter 1 2026', 'Bag Babies', 6::integer, 5::integer),
    ('Winter 1 2026', 'Came from Dicks', 8::integer, 7::integer),
    ('Winter 2 2026', 'Corn Kitties', NULL::integer, 4::integer),
    ('Winter 2 2026', 'Here for Fireball', NULL::integer, 5::integer),
    ('Winter 2 2026', 'Sour Patch Kids', NULL::integer, 5::integer),
    ('Summer 2 2026', 'On a Mission', 10::integer, 9::integer),
    ('Summer 2 2026', 'Sha-Bags', 10::integer, 9::integer),
    ('Summer 2 2026', 'The Cornholy Trinity', 10::integer, 9::integer),
    ('Summer 2 2026', 'Burning Holes & Taking Souls', 6::integer, 5::integer)
  ) AS v(season, team, old_place, new_place)
  JOIN public.seasons s ON s.name = v.season AND s.is_archived
  JOIN public.teams t ON t.name = v.team
  WHERE tss.season_id = s.id AND tss.team_id = t.id
    AND tss.playoff_rank IS NOT DISTINCT FROM v.old_place;
  GET DIAGNOSTICS v_done = ROW_COUNT;

  IF v_done <> 12 THEN
    RAISE EXCEPTION 'STOP: found % rows, expected 12. Nothing was changed.', v_done;
  END IF;

  SELECT md5(string_agg((to_jsonb(x) - 'playoff_rank')::text, '|' ORDER BY x.season_id, x.team_id))
  INTO v_after FROM public.team_season_stats x;
  IF v_after IS DISTINCT FROM v_before THEN
    RAISE EXCEPTION 'STOP: another column changed. Nothing was changed.';
  END IF;
END;
$$;

COMMIT;
