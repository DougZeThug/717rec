-- Undo correct_older_playoff_places.sql: put the 46 old season places back.
--
-- NOT A MIGRATION. See docs/OPERATIONS.md section 6m.
-- Paste the WHOLE file into the Supabase SQL Editor, and only to go back.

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
    ('Summer 2 2025', 'Baggin'' & Braggin''', 1::integer, 3::integer),
    ('Summer 2 2025', 'Wrong Hole', 2::integer, 1::integer),
    ('Summer 2 2025', 'Happy Valley Hole Hunters', 3::integer, 2::integer),
    ('Summer 2 2025', 'Miracle @ Marion', 7::integer, 3::integer),
    ('Summer 2 2025', 'Believers', 9::integer, 8::integer),
    ('Summer 2 2025', 'Hole Violators', 5::integer, 6::integer),
    ('Summer 2 2025', 'Shut Your Cornhole', 7::integer, 8::integer),
    ('Summer 2 2025', 'Bag Babies', 9::integer, 10::integer),
    ('Summer 2 2025', 'Toss D.Bag', 3::integer, 6::integer),
    ('Summer 2 2025', 'Buttery Nips', 4::integer, 7::integer),
    ('Summer 2 2025', 'On a Mission', 5::integer, 7::integer),
    ('Summer 2 2025', 'Double Trouble', 7::integer, 8::integer),
    ('Summer 2 2025', 'The Undigestibles', 7::integer, 4::integer),
    ('Summer 2 2025', 'Burning Holes & Taking Souls', 4::integer, 6::integer),
    ('Summer 2 2025', 'Corn Kitties', 5::integer, 4::integer),
    ('Spring 2026', 'Pepperoni Cheesers', 7::integer, 9::integer),
    ('Spring 2026', 'Hole Burners', 9::integer, 7::integer),
    ('Spring 2025', 'Seize the Maize', 5::integer, 6::integer),
    ('Spring 2025', 'Hole Burners', 7::integer, 8::integer),
    ('Spring 2025', 'Tom & Tom', 5::integer, 6::integer),
    ('Spring 2025', 'On a Mission', 7::integer, 8::integer),
    ('Spring 2025', 'Bumbleweed', 5::integer, 6::integer),
    ('Spring 2025', 'Sour Patch Kids', 5::integer, 6::integer),
    ('Spring 2025', 'Smacked ', 7::integer, 8::integer),
    ('Summer 1 2025', 'Birds of Prey', 5::integer, 8::integer),
    ('Summer 1 2025', 'Hole Burners', 5::integer, 6::integer),
    ('Summer 1 2025', 'Baggin'' & Braggin''', 7::integer, 5::integer),
    ('Summer 1 2025', 'Bag Babies', 9::integer, 11::integer),
    ('Summer 1 2025', 'Came from Dicks', 9::integer, 10::integer),
    ('Summer 1 2025', 'Bag Assassins', 3::integer, 4::integer),
    ('Summer 1 2025', 'Happy Valley Hole Hunters', 4::integer, 6::integer),
    ('Summer 1 2025', 'Smooth Sliders', 5::integer, 3::integer),
    ('Summer 1 2025', 'Wrong Hole', 7::integer, 8::integer),
    ('Summer 1 2025', 'Massive Sacks', 3::integer, 4::integer),
    ('Summer 1 2025', 'Buttery Nips', 4::integer, 3::integer),
    ('Summer 1 2025', 'Double Trouble', 5::integer, 6::integer),
    ('Summer 1 2025', 'The Undigestibles', 7::integer, 8::integer),
    ('Summer 1 2025', 'Corn Kitties', 5::integer, 6::integer),
    ('Summer 1 2025', 'Red Roof Rockets', 7::integer, 8::integer),
    ('Fall 2025', 'Pepperoni Cheesers', 5::integer, 6::integer),
    ('Fall 2025', 'Hole Burners', 7::integer, 10::integer),
    ('Fall 2025', 'Bag Babies', 9::integer, 8::integer),
    ('Fall 2025', 'Jerm', 5::integer, 6::integer),
    ('Fall 2025', 'Double Trouble', 7::integer, 8::integer),
    ('Fall 2025', 'Cornographic Material', 5::integer, 6::integer),
    ('Winter 1 2026', 'Smooth Sliders', 5::integer, 6::integer)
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
