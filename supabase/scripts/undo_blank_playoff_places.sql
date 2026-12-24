-- Undo fill_blank_playoff_places.sql: make the 28 places empty again.
--
-- NOT A MIGRATION. Paste the WHOLE file into the Supabase SQL Editor, and only to
-- go back. See docs/OPERATIONS.md section 6m.
--
-- Before the fill, every place 4 and lower in these two seasons was empty. So the
-- undo empties the rows of these two seasons that hold the bracket's own place, 4
-- or lower. It stops and changes nothing unless it finds exactly 28.

BEGIN;

DO $$
DECLARE
  v_done integer;
BEGIN
  UPDATE public.team_season_stats tss
  SET playoff_rank = NULL
  FROM public.brackets b
  JOIN public.playoff_team_records r ON r.bracket_id = b.id
  WHERE tss.season_id IN ('02572002-9c31-467c-99db-bd3bbf2cdf7c',  -- Fall 2026
                          '9cd55eb8-672c-4a43-a9df-3552a7759cca')  -- Winter 2 2026
    AND b.season_id = tss.season_id AND r.team_id = tss.team_id
    AND r.placement >= 4 AND tss.playoff_rank = r.placement;
  GET DIAGNOSTICS v_done = ROW_COUNT;

  IF v_done <> 28 THEN
    RAISE EXCEPTION 'STOP: found % rows, expected 28. Nothing was changed.', v_done;
  END IF;
END;
$$;

COMMIT;
