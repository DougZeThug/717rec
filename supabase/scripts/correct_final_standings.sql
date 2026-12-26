-- Make the last playoff places match the brackets (the brackets are the source of truth).
--   1. 11 places in the Final Standings table of four old brackets.
--   2. Two Fall 2025 season places of teams that dropped out and played no bracket
--      match: they get no place.
--
-- NOT A MIGRATION. See docs/OPERATIONS.md section 6m.
-- It ran on the live database on 2026-12-26, after Doug's yes. A second run stops by
-- itself. It changes nothing unless all 13 old places are found.

BEGIN;

DO $$
DECLARE
  v_done integer;
BEGIN
  UPDATE public.playoff_team_records r
  SET placement = v.new_place
  FROM (VALUES
    ('Summer 2 2025', 'Summer 2 (COMP) Playoffs', 'Hole Violators', 8, 5),
    ('Summer 2 2025', 'Summer 2 (COMP) Playoffs', 'Pepperoni Cheesers', 6, 7),
    ('Summer 2 2025', 'Summer 2 (COMP) Playoffs', 'Bag Babies', 10, 9),
    ('Summer 2 2025', 'Summer 2 (INT1) Playoffs', 'Wrong Hole', 3, 2),
    ('Summer 2 2025', 'Summer 2 (INT1) Playoffs', 'Happy Valley Hole Hunters', 2, 3),
    ('Summer 2 2025', 'Summer 2 (INT1) Playoffs', 'Miracle @ Marion', 8, 7),
    ('Spring 2026', 'Competitive Spring 2026', 'Bumbleweed', 6, 5),
    ('Spring 2026', 'Competitive Spring 2026', 'Pepperoni Cheesers', 8, 7),
    ('Spring 2026', 'Intermediate Spring 2026', 'Sweat Bandits', 6, 5),
    ('Spring 2026', 'Intermediate Spring 2026', 'Bag Assassins', 8, 7),
    ('Spring 2026', 'Intermediate Spring 2026', 'On a Mission', 10, 9)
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
    ('Bag Assassins', 5, NULL::integer),
    ('Shut Your Cornhole', 6, NULL::integer)
  ) AS v(team, old_place, new_place)
  JOIN public.seasons s ON s.name = 'Fall 2025' AND s.is_archived
  JOIN public.teams t ON t.name = v.team
  WHERE tss.season_id = s.id AND tss.team_id = t.id
    AND tss.playoff_rank IS NOT DISTINCT FROM v.old_place
    AND NOT EXISTS (
      SELECT 1 FROM public.brackets b
      JOIN public.playoff_matches pm ON pm.bracket_id = b.id
      WHERE b.season_id = tss.season_id AND tss.team_id IN (pm.team1_id, pm.team2_id)
    );
  GET DIAGNOSTICS v_done = ROW_COUNT;
  IF v_done <> 2 THEN
    RAISE EXCEPTION 'STOP: found % season rows, expected 2. Nothing was changed.', v_done;
  END IF;
END;
$$;

COMMIT;
