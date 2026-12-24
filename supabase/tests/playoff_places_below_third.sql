\set ON_ERROR_STOP on

-- Closing a season must give every team its playoff place, not only the top three.
--
--   * A finished bracket is locked, and its matches then have status 'archived'.
--     archive_season read only 'completed' ones, so places 4 and lower stayed NULL.
--   * Two teams that go out in the same losers-bracket round share a place. Both
--     archive_season and finalize_playoffs split them when one had lost later in
--     the winners bracket.

BEGIN;

DO $$
DECLARE
  v_admin_id    uuid := '00000000-0000-0000-0000-0000000da001';
  v_division_id uuid := '00000000-0000-0000-0000-0000000dc001';
  -- Season 1 is closed by archive_season, season 2 by finalize_playoffs.
  v_season_id   uuid;
  v_bracket_id  uuid;
  v_round       integer;
  v_team        uuid[];
  v_places      integer[];
  -- Team 1 to team 8. Team 3 lost in winners round 2 and team 6 in winners round
  -- 1, but both went out in losers round 2: a shared 5th place.
  v_expected    integer[] := ARRAY[1, 2, 5, 3, 4, 5, 7, 7];
BEGIN
  -- This trigger is in the repo but NOT on the live database (see
  -- match_delete_badges.sql). It would drop the season rows this test reads.
  DROP TRIGGER IF EXISTS trigger_cleanup_orphaned_stats ON public.matches;

  UPDATE public.seasons SET is_active = false WHERE is_active = true;

  PERFORM set_config('session_replication_role', 'replica', true);
  INSERT INTO public.profiles (id, username, full_name, is_admin)
  VALUES (v_admin_id, 'places-admin', 'Places Admin', true)
  ON CONFLICT (id) DO UPDATE SET is_admin = true;
  PERFORM set_config('session_replication_role', 'origin', true);
  PERFORM auth.set_test_claims(v_admin_id);

  INSERT INTO public.divisions (id, name, display_division)
  VALUES (v_division_id, 'Places Competitive', 'Places Competitive');

  SELECT array_agg(('00000000-0000-0000-0000-0000000dd00' || n)::uuid ORDER BY n)
  INTO v_team FROM generate_series(1, 8) n;
  INSERT INTO public.teams (id, name, division_id, wins, losses, game_wins, game_losses)
  SELECT v_team[n], 'Places Team ' || n, v_division_id, 0, 0, 0, 0 FROM generate_series(1, 8) n;

  FOR v_round IN 1..2 LOOP
    v_season_id  := ('00000000-0000-0000-0000-0000000db00' || v_round)::uuid;
    v_bracket_id := ('00000000-0000-0000-0000-0000000de00' || v_round)::uuid;

    INSERT INTO public.seasons (id, name, start_date, is_active, is_archived, playoffs_active)
    VALUES (v_season_id, 'Places Season ' || v_round, '2026-01-01', false, false, true);
    INSERT INTO public.team_season_stats (season_id, team_id, match_wins, match_losses,
                                          game_wins, game_losses, division_name, recorded_at)
    SELECT v_season_id, v_team[n], 1, 1, 2, 2, 'Places Competitive', now()
    FROM generate_series(1, 8) n;
    -- One played night: archiving drops the season row of a team with no matches.
    INSERT INTO public.matches (team1_id, team2_id, winner_id, loser_id, season_id,
                                round_number, iscompleted, team1_game_wins, team2_game_wins)
    SELECT v_team[n], v_team[n + 4], v_team[n], v_team[n + 4], v_season_id, 1, true, 2, 1
    FROM generate_series(1, 4) n;
    INSERT INTO public.brackets (id, title, season_id, division_id, wb_champion_id, format)
    VALUES (v_bracket_id, 'Places Bracket ' || v_round, v_season_id, v_division_id,
            v_team[1], 'double_elimination');
    INSERT INTO public.participants (bracket_id, team_id, name)
    SELECT v_bracket_id, v_team[n], 'Places Team ' || n FROM generate_series(1, 8) n;

    -- Every match is locked, as it is in a finished bracket.
    INSERT INTO public.playoff_matches (bracket_id, match_type, round, position, status,
                                        team1_id, team2_id, winner_id, loser_id)
    SELECT v_bracket_id, m.kind::public.playoff_match_type, m.round, m.pos, 'archived',
           v_team[m.won], v_team[m.lost], v_team[m.won], v_team[m.lost]
    FROM (VALUES
      ('winners', 1, 1, 1, 8), ('winners', 1, 2, 4, 5),
      ('winners', 1, 3, 2, 7), ('winners', 1, 4, 3, 6),
      ('winners', 2, 1, 1, 4), ('winners', 2, 2, 2, 3),
      ('winners', 3, 1, 1, 2),
      ('losers',  1, 1, 5, 8), ('losers',  1, 2, 6, 7),
      ('losers',  2, 1, 4, 6), ('losers',  2, 2, 5, 3),
      ('losers',  3, 1, 4, 5),
      ('losers',  4, 1, 2, 4),
      ('finals',  1, 1, 1, 2)
    ) AS m(kind, round, pos, won, lost);

    IF v_round = 1 THEN
      PERFORM public.archive_season(v_season_id, v_team[1], v_team[2], v_team[4]);
    ELSE
      PERFORM public.finalize_playoffs(v_season_id, v_team[1], v_team[2], v_team[4]);
    END IF;

    SELECT array_agg(tss.playoff_rank ORDER BY tss.team_id) INTO v_places
    FROM public.team_season_stats tss WHERE tss.season_id = v_season_id;

    IF v_places IS DISTINCT FROM v_expected THEN
      RAISE EXCEPTION '% gave places %, expected %',
        CASE v_round WHEN 1 THEN 'archive_season' ELSE 'finalize_playoffs' END,
        v_places, v_expected;
    END IF;
  END LOOP;

  RAISE NOTICE 'playoff places below third smoke test passed';
END;
$$;

ROLLBACK;
