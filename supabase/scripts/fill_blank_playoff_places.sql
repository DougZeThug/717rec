-- Fill the 28 blank playoff places of Fall 2026 (18) and Winter 2 2026 (10).
--
-- NOT A MIGRATION. Paste the WHOLE file into the Supabase SQL Editor and run it.
-- Steps, checks and the way back: docs/OPERATIONS.md section 6m.
--
-- WHAT IT DOES. It copies the place from the finished bracket
-- (playoff_team_records.placement) into team_season_stats.playoff_rank. It
-- writes only a place that is EMPTY. It never changes a stored place, a title, a
-- runner-up, a record or a score.
--
-- THE GUARD. It looks at those two seasons only. It stops and changes nothing unless it finds exactly 28 rows, all
-- from finished brackets of archived seasons, one bracket for each team and
-- season, and no place above 4th. A second run finds 0 rows, so it stops too.
--
-- Runs in a single transaction. If a check fails, nothing is applied.

BEGIN;

DO $$
DECLARE
  v_found integer;
  v_bad   integer;
  v_done  integer;
BEGIN
  CREATE TEMP TABLE blank_places ON COMMIT DROP AS
  SELECT tss.season_id, tss.team_id, min(r.placement) AS place,
         count(*) AS brackets_played,
         bool_and(b.state = 'completed' AND s.is_archived) AS closed,
         bool_or(tss.champion OR tss.runner_up) AS has_title
  FROM public.team_season_stats tss
  JOIN public.seasons s ON s.id = tss.season_id
  JOIN public.brackets b ON b.season_id = tss.season_id
  JOIN public.playoff_team_records r ON r.bracket_id = b.id AND r.team_id = tss.team_id
  WHERE tss.playoff_rank IS NULL AND r.placement IS NOT NULL
    AND tss.season_id IN ('02572002-9c31-467c-99db-bd3bbf2cdf7c',  -- Fall 2026
                          '9cd55eb8-672c-4a43-a9df-3552a7759cca')  -- Winter 2 2026
  GROUP BY tss.season_id, tss.team_id;

  SELECT count(*),
         count(*) FILTER (WHERE brackets_played <> 1 OR closed IS NOT TRUE
                             OR has_title IS TRUE OR place < 4)
  INTO v_found, v_bad FROM blank_places;

  IF v_found <> 28 OR v_bad <> 0 THEN
    RAISE EXCEPTION 'STOP: expected 28 clean blank places, found % (% not clean). Nothing was changed.',
      v_found, v_bad;
  END IF;

  UPDATE public.team_season_stats tss
  SET playoff_rank = p.place
  FROM blank_places p
  WHERE tss.season_id = p.season_id AND tss.team_id = p.team_id
    AND tss.playoff_rank IS NULL;
  GET DIAGNOSTICS v_done = ROW_COUNT;

  IF v_done <> 28 THEN
    RAISE EXCEPTION 'STOP: changed % rows, expected 28. Nothing was changed.', v_done;
  END IF;
END;
$$;

COMMIT;
