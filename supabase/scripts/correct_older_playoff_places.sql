-- Make 46 older season places match the bracket matches.
--
-- NOT A MIGRATION. See docs/OPERATIONS.md section 6m.
-- It ran on the live database on 2026-12-26, after Doug's yes. A second run stops by
-- itself. It changes nothing unless all 46 old places are found.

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
    ('Summer 2 2025', 'Baggin'' & Braggin''', 3::integer, 1::integer),
    ('Summer 2 2025', 'Wrong Hole', 1::integer, 2::integer),
    ('Summer 2 2025', 'Happy Valley Hole Hunters', 2::integer, 3::integer),
    ('Summer 2 2025', 'Miracle @ Marion', 3::integer, 7::integer),
    ('Summer 2 2025', 'Believers', 8::integer, 9::integer),
    ('Summer 2 2025', 'Hole Violators', 6::integer, 5::integer),
    ('Summer 2 2025', 'Shut Your Cornhole', 8::integer, 7::integer),
    ('Summer 2 2025', 'Bag Babies', 10::integer, 9::integer),
    ('Summer 2 2025', 'Toss D.Bag', 6::integer, 3::integer),
    ('Summer 2 2025', 'Buttery Nips', 7::integer, 4::integer),
    ('Summer 2 2025', 'On a Mission', 7::integer, 5::integer),
    ('Summer 2 2025', 'Double Trouble', 8::integer, 7::integer),
    ('Summer 2 2025', 'The Undigestibles', 4::integer, 7::integer),
    ('Summer 2 2025', 'Burning Holes & Taking Souls', 6::integer, 4::integer),
    ('Summer 2 2025', 'Corn Kitties', 4::integer, 5::integer),
    ('Spring 2026', 'Pepperoni Cheesers', 9::integer, 7::integer),
    ('Spring 2026', 'Hole Burners', 7::integer, 9::integer),
    ('Spring 2025', 'Seize the Maize', 6::integer, 5::integer),
    ('Spring 2025', 'Hole Burners', 8::integer, 7::integer),
    ('Spring 2025', 'Tom & Tom', 6::integer, 5::integer),
    ('Spring 2025', 'On a Mission', 8::integer, 7::integer),
    ('Spring 2025', 'Bumbleweed', 6::integer, 5::integer),
    ('Spring 2025', 'Sour Patch Kids', 6::integer, 5::integer),
    ('Spring 2025', 'Smacked ', 8::integer, 7::integer),
    ('Summer 1 2025', 'Birds of Prey', 8::integer, 5::integer),
    ('Summer 1 2025', 'Hole Burners', 6::integer, 5::integer),
    ('Summer 1 2025', 'Baggin'' & Braggin''', 5::integer, 7::integer),
    ('Summer 1 2025', 'Bag Babies', 11::integer, 9::integer),
    ('Summer 1 2025', 'Came from Dicks', 10::integer, 9::integer),
    ('Summer 1 2025', 'Bag Assassins', 4::integer, 3::integer),
    ('Summer 1 2025', 'Happy Valley Hole Hunters', 6::integer, 4::integer),
    ('Summer 1 2025', 'Smooth Sliders', 3::integer, 5::integer),
    ('Summer 1 2025', 'Wrong Hole', 8::integer, 7::integer),
    ('Summer 1 2025', 'Massive Sacks', 4::integer, 3::integer),
    ('Summer 1 2025', 'Buttery Nips', 3::integer, 4::integer),
    ('Summer 1 2025', 'Double Trouble', 6::integer, 5::integer),
    ('Summer 1 2025', 'The Undigestibles', 8::integer, 7::integer),
    ('Summer 1 2025', 'Corn Kitties', 6::integer, 5::integer),
    ('Summer 1 2025', 'Red Roof Rockets', 8::integer, 7::integer),
    ('Fall 2025', 'Pepperoni Cheesers', 6::integer, 5::integer),
    ('Fall 2025', 'Hole Burners', 10::integer, 7::integer),
    ('Fall 2025', 'Bag Babies', 8::integer, 9::integer),
    ('Fall 2025', 'Jerm', 6::integer, 5::integer),
    ('Fall 2025', 'Double Trouble', 8::integer, 7::integer),
    ('Fall 2025', 'Cornographic Material', 6::integer, 5::integer),
    ('Winter 1 2026', 'Smooth Sliders', 6::integer, 5::integer)
  ) AS v(season, team, old_place, new_place)
  JOIN public.seasons s ON s.name = v.season AND s.is_archived
  JOIN public.teams t ON t.name = v.team
  WHERE tss.season_id = s.id AND tss.team_id = t.id
    AND tss.playoff_rank IS NOT DISTINCT FROM v.old_place;
  GET DIAGNOSTICS v_done = ROW_COUNT;

  IF v_done <> 46 THEN
    RAISE EXCEPTION 'STOP: found % rows, expected 46. Nothing was changed.', v_done;
  END IF;

  SELECT md5(string_agg((to_jsonb(x) - 'playoff_rank')::text, '|' ORDER BY x.season_id, x.team_id))
  INTO v_after FROM public.team_season_stats x;
  IF v_after IS DISTINCT FROM v_before THEN
    RAISE EXCEPTION 'STOP: another column changed. Nothing was changed.';
  END IF;
END;
$$;

COMMIT;
