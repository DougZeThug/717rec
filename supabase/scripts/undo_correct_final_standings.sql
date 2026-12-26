-- Undo correct_final_standings.sql: put the 11 old Final Standings places and the
-- two Fall 2025 places back.
--
-- NOT A MIGRATION. See docs/OPERATIONS.md section 6m.
-- Paste the WHOLE file into the Supabase SQL Editor, and only to go back.

BEGIN;

DO $$
DECLARE
  v_done integer;
BEGIN
  UPDATE public.playoff_team_records r
  SET placement = v.new_place
  FROM (VALUES
    ('Summer 2 2025', 'Summer 2 (COMP) Playoffs', 'Hole Violators', 5, 8),
    ('Summer 2 2025', 'Summer 2 (COMP) Playoffs', 'Pepperoni Cheesers', 7, 6),
    ('Summer 2 2025', 'Summer 2 (COMP) Playoffs', 'Bag Babies', 9, 10),
    ('Summer 2 2025', 'Summer 2 (INT1) Playoffs', 'Wrong Hole', 2, 3),
    ('Summer 2 2025', 'Summer 2 (INT1) Playoffs', 'Happy Valley Hole Hunters', 3, 2),
    ('Summer 2 2025', 'Summer 2 (INT1) Playoffs', 'Miracle @ Marion', 7, 8),
    ('Spring 2026', 'Competitive Spring 2026', 'Bumbleweed', 5, 6),
    ('Spring 2026', 'Competitive Spring 2026', 'Pepperoni Cheesers', 7, 8),
    ('Spring 2026', 'Intermediate Spring 2026', 'Sweat Bandits', 5, 6),
    ('Spring 2026', 'Intermediate Spring 2026', 'Bag Assassins', 7, 8),
    ('Spring 2026', 'Intermediate Spring 2026', 'On a Mission', 9, 10)
  ) AS v(season, bracket, team, old_place, new_place)
  JOIN public.seasons s ON s.name = v.season AND s.is_archived
  JOIN public.brackets b ON b.season_id = s.id AND b.title = v.bracket
  JOIN public.teams t ON t.name = v.team
  WHERE r.bracket_id = b.id AND r.team_id = t.id AND r.placement = v.old_place;
  GET DIAGNOSTICS v_done = ROW_COUNT;
  IF v_done <> 11 THEN
    RAISE EXCEPTION 'STOP: found % Final Standings rows, expected 11. Nothing was changed.', v_done;
  END IF;

  UPDATE public.team_season_stats tss
  SET playoff_rank = v.new_place
  FROM (VALUES
    ('Bag Assassins', NULL::integer, 5),
    ('Shut Your Cornhole', NULL::integer, 6)
  ) AS v(team, old_place, new_place)
  JOIN public.seasons s ON s.name = 'Fall 2025' AND s.is_archived
  JOIN public.teams t ON t.name = v.team
  WHERE tss.season_id = s.id AND tss.team_id = t.id
    AND tss.playoff_rank IS NOT DISTINCT FROM v.old_place;
  GET DIAGNOSTICS v_done = ROW_COUNT;
  IF v_done <> 2 THEN
    RAISE EXCEPTION 'STOP: found % season rows, expected 2. Nothing was changed.', v_done;
  END IF;
END;
$$;

COMMIT;
