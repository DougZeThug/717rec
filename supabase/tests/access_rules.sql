\set ON_ERROR_STOP on

-- Access rules added after the 2026-12-24 and 2026-12-28 security scans. Each case acts as the
-- real API role (anon / authenticated) and tries the thing that must not work,
-- then the normal thing that must still work. See docs/RLS_NOTES.md.

BEGIN;

-- Ids shared by every block below.
CREATE TEMP TABLE ids ON COMMIT DROP AS SELECT
  '00000000-0000-0000-0000-0000acce0001'::uuid AS admin_id,
  '00000000-0000-0000-0000-0000acce0002'::uuid AS member_id,   -- approved, team 1
  '00000000-0000-0000-0000-0000acce0003'::uuid AS pending_id,  -- asked to join team 1
  '00000000-0000-0000-0000-0000acce0004'::uuid AS ghost_id,    -- signed in, no profile
  '00000000-0000-0000-0000-0000acce0011'::uuid AS team1_id,
  '00000000-0000-0000-0000-0000acce0012'::uuid AS team2_id,
  '00000000-0000-0000-0000-0000acce0021'::uuid AS season_open,
  '00000000-0000-0000-0000-0000acce0022'::uuid AS season_old,
  '00000000-0000-0000-0000-0000acce0031'::uuid AS match_id,
  '00000000-0000-0000-0000-0000acce0041'::uuid AS p_active,
  '00000000-0000-0000-0000-0000acce0042'::uuid AS p_left,      -- inactive, never played
  '00000000-0000-0000-0000-0000acce0043'::uuid AS p_left_played,
  '00000000-0000-0000-0000-0000acce0044'::uuid AS p_other,
  '00000000-0000-0000-0000-0000acce0051'::uuid AS edition_id,
  '00000000-0000-0000-0000-0000acce0061'::uuid AS version_live,
  '00000000-0000-0000-0000-0000acce0062'::uuid AS version_draft;
GRANT SELECT ON ids TO anon, authenticated;

DO $$
DECLARE i record;
BEGIN
  SELECT * INTO i FROM ids;
  UPDATE public.seasons SET is_active = false WHERE is_active;
  INSERT INTO auth.users (id, email) VALUES
    (i.admin_id, 'acc-admin@example.test'), (i.member_id, 'acc-member@example.test'),
    (i.pending_id, 'acc-pending@example.test'), (i.ghost_id, 'acc-ghost@example.test');
  PERFORM set_config('session_replication_role', 'replica', true);
  DELETE FROM public.profiles WHERE id = i.ghost_id;
  INSERT INTO public.profiles (id, username, is_admin) VALUES
    (i.admin_id, 'acc_admin', true), (i.member_id, 'acc_member', false), (i.pending_id, 'acc_pending', false)
  ON CONFLICT (id) DO UPDATE SET username = EXCLUDED.username, is_admin = EXCLUDED.is_admin;
  PERFORM set_config('session_replication_role', 'origin', true);

  INSERT INTO public.seasons (id, name, start_date, is_active, confirmation_open) VALUES
    (i.season_open, 'Access Open', '2026-06-01', true, true),
    (i.season_old, 'Access Old', '2026-01-01', false, false);
  INSERT INTO public.teams (id, name, wins, losses) VALUES
    (i.team1_id, 'Access Team 1', 0, 0), (i.team2_id, 'Access Team 2', 0, 0);
  INSERT INTO public.team_memberships (user_id, team_id, is_approved, approved_by, approved_at)
  VALUES (i.member_id, i.team1_id, true, i.admin_id, now());
  INSERT INTO public.team_players (id, team_id, display_name, is_active) VALUES
    (i.p_active, i.team1_id, 'Active', true), (i.p_left, i.team1_id, 'Left', false),
    (i.p_left_played, i.team1_id, 'Left Played', false), (i.p_other, i.team2_id, 'Other', true);
  INSERT INTO public.matches (id, team1_id, team2_id, season_id, round_number, iscompleted)
  VALUES (i.match_id, i.team1_id, i.team2_id, i.season_open, 1, false);
  INSERT INTO public.team_badge_events (team_id, badge_type, is_active) VALUES
    (i.team1_id, 'cold_streak', false), (i.team1_id, 'recreational_champion', false),
    (i.team1_id, 'broom_crew', true);

  DELETE FROM public.challonge_fallback_brackets;
  DELETE FROM public.challonge_fallback_config;
  INSERT INTO public.challonge_fallback_config (enabled, header_title, header_subtitle) VALUES (false, 'Off', 'Off');
  INSERT INTO public.challonge_fallback_brackets (title, slug) VALUES ('Hidden one', 'abc');

  INSERT INTO public.recap_editions (id, season_id, week_number, status, season_slug, season_name)
  VALUES (i.edition_id, i.season_open, 1, 'draft', 'access-open', 'Access Open');
  INSERT INTO public.recap_edition_versions (id, edition_id, facts, headline, caption, caption_source, graphic_url) VALUES
    (i.version_live, i.edition_id, '{}', 'Live', 'c', 'manual', 'https://x.test/functions/v1/recap-image/access-open/week-1-a.png'),
    (i.version_draft, i.edition_id, '{}', 'Draft', 'c', 'manual', 'https://x.test/functions/v1/recap-image/access-open/week-1-b.png');
  UPDATE public.recap_editions SET status = 'published', published_version_id = i.version_live, published_at = now(), first_published_at = now() WHERE id = i.edition_id;
  -- The hosted database grants these by default, and its storage has row
  -- security on. The CI stand-in has neither.
  GRANT SELECT, INSERT, UPDATE ON public.team_requests, public.season_team_participation TO authenticated;
  GRANT SELECT ON public.team_badge_events TO anon, authenticated;
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  GRANT SELECT ON storage.objects TO anon, authenticated;
  INSERT INTO storage.objects (bucket_id, name) VALUES
    ('recap-graphics', 'access-open/week-1-a.png'), ('recap-graphics', 'access-open/week-1-b.png');
END $$;

-- ── 1. The admin check: no profile means no ──────────────────────────────────
DO $$
DECLARE i record; v_call text; v_err text;
BEGIN
  SELECT * INTO i FROM ids;
  PERFORM auth.set_test_claims(i.ghost_id);
  IF public.current_user_is_admin() IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'an account with no profile must read as false, got %', public.current_user_is_admin();
  END IF;
  SET LOCAL ROLE authenticated;
  FOREACH v_call IN ARRAY ARRAY[
    format('SELECT public.finalize_live_match(%L)', i.match_id),
    format('SELECT public.start_game_with_roster(%L,1,%L,ARRAY[%L]::uuid[],%L,ARRAY[%L]::uuid[])', i.match_id, i.team1_id, i.p_active, i.team2_id, i.p_other),
    format('SELECT public.reopen_live_match(%L)', i.match_id),
    format('SELECT public.approve_match_result(%L,%L,%L,2,0)', i.match_id, i.team1_id, i.team2_id),
    format('SELECT public.resubmit_match_result(%L,%L,%L,2,0)', i.match_id, i.team1_id, i.team2_id),
    format('SELECT public.mark_match_as_tie(%L)', i.match_id),
    format('SELECT public.archive_season(%L,NULL,NULL,NULL)', i.season_open),
    format('SELECT public.partial_archive_season(%L)', i.season_open),
    format('SELECT public.activate_season_with_partial_archive(%L)', i.season_old),
    format('SELECT public.finalize_playoffs(%L,NULL,NULL,NULL)', i.season_open),
    format('SELECT public.finalize_bracket_standings(%L)', i.season_open),
    format('SELECT public.replace_playoff_games(%L,%L)', i.match_id, '[]'),
    format('SELECT public.batch_update_team_seeds(%L)', '[]'),
    format('SELECT public.reset_division_seeds(%L)', i.team1_id),
    format('SELECT public.admin_recompute_season_power(%L)', i.season_open),
    'SELECT public.admin_set_power_score_weights(40,45,15)',
    'SELECT * FROM public.admin_power_unification_status()',
    'SELECT * FROM public.admin_get_pre_unification_team_power()',
    'SELECT * FROM public.admin_get_pre_unification_season_stats()'
  ] LOOP
    v_err := NULL;
    BEGIN
      EXECUTE v_call;
    EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
    END;
    IF v_err IS NULL OR v_err !~* '(admin|not authorized|permission denied)' THEN
      RAISE EXCEPTION 'an account with no profile was not refused by % (%)', v_call, COALESCE(v_err, 'it ran');
    END IF;
  END LOOP;
  RESET ROLE;
END $$;

-- ── 2. The server sets the times ─────────────────────────────────────────────
DO $$
DECLARE
  i record;
  c_old constant timestamptz := '2020-01-01 00:00:00+00';
  v_id uuid;
  v_time timestamptz;
  v_row record;
BEGIN
  SELECT * INTO i FROM ids;
  PERFORM auth.set_test_claims(NULL);
  SET LOCAL ROLE anon;
  INSERT INTO public.blind_draw_signups (event_date, first_name, last_initial, created_at)
  VALUES ('2099-01-01', 'Access', 'A', c_old);
  RESET ROLE;
  IF EXISTS (SELECT 1 FROM public.blind_draw_signups WHERE event_date = '2099-01-01' AND (created_at <> now() OR last_initial <> 'A')) THEN
    RAISE EXCEPTION 'a visitor chose the sign-up time';
  END IF;

  PERFORM auth.set_test_claims(i.member_id);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.match_comments (match_id, user_id, username, content, created_at)
  VALUES (i.match_id, i.member_id, 'x', 'hi', c_old) RETURNING id INTO v_id;
  UPDATE public.match_comments SET created_at = c_old WHERE id = v_id;
  SELECT * INTO v_row FROM public.match_comments WHERE id = v_id;
  IF v_row.created_at <> now() THEN RAISE EXCEPTION 'a comment time was chosen by its author'; END IF;

  INSERT INTO public.team_requests (team_id, request_type, submitted_by, created_at, updated_at)
  VALUES (i.team1_id, 'TIME_CHANGE', i.member_id, c_old, c_old);
  IF NOT EXISTS (SELECT 1 FROM public.team_requests WHERE submitted_by = i.member_id AND created_at = now() AND updated_at = now()) THEN
    RAISE EXCEPTION 'a team request was backdated';
  END IF;

  INSERT INTO public.messages (user_id, username, content, category, created_at, updated_at, is_edited)
  VALUES (i.member_id, 'x', 'first', 'General', c_old, c_old, true) RETURNING id INTO v_id;
  SELECT * INTO v_row FROM public.messages WHERE id = v_id;
  IF v_row.created_at <> now() OR v_row.updated_at <> now() OR v_row.is_edited THEN
    RAISE EXCEPTION 'a new message carried its own times';
  END IF;
  UPDATE public.messages SET content = 'second', is_edited = false, created_at = c_old WHERE id = v_id;
  UPDATE public.messages SET is_edited = false, updated_at = c_old WHERE id = v_id;
  SELECT * INTO v_row FROM public.messages WHERE id = v_id;
  IF NOT v_row.is_edited OR v_row.created_at <> now() OR v_row.updated_at <> now() OR v_row.content <> 'second' THEN
    RAISE EXCEPTION 'the edited mark or a time of a message was changed by its author';
  END IF;

  INSERT INTO public.message_reactions (message_id, user_id, emoji, created_at) VALUES (v_id, i.member_id, 'x', c_old);
  INSERT INTO public.match_reactions (match_id, user_id, emoji, created_at) VALUES (i.match_id, i.member_id, 'x', c_old);
  UPDATE public.match_reactions SET created_at = c_old WHERE user_id = i.member_id;
  IF EXISTS (SELECT 1 FROM public.message_reactions WHERE user_id = i.member_id AND created_at <> now())
     OR EXISTS (SELECT 1 FROM public.match_reactions WHERE user_id = i.member_id AND created_at <> now()) THEN
    RAISE EXCEPTION 'a reaction was backdated';
  END IF;

  INSERT INTO public.team_players (team_id, display_name, created_at) VALUES (i.team1_id, 'Dated', c_old) RETURNING id INTO v_id;
  UPDATE public.team_players SET created_at = c_old, display_name = 'Dated 2' WHERE id = v_id;
  IF NOT EXISTS (SELECT 1 FROM public.team_players WHERE id = v_id AND created_at = now() AND display_name = 'Dated 2') THEN
    RAISE EXCEPTION 'a player entry was backdated, or a rename was lost';
  END IF;

  SELECT created_at INTO v_time FROM public.profiles WHERE id = i.member_id;
  UPDATE public.profiles SET created_at = c_old, full_name = 'Access Member' WHERE id = i.member_id;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = i.member_id AND created_at IS NOT DISTINCT FROM v_time AND full_name = 'Access Member') THEN
    RAISE EXCEPTION 'a profile was backdated, or a name change was lost';
  END IF;
  RESET ROLE;
  DELETE FROM public.team_players WHERE display_name = 'Dated 2';
END $$;

-- Saving a profile works, the way the app writes it (an upsert). The rule once
-- read its own table, and every save failed.
DO $$
DECLARE i record; v_n integer; v_err text;
BEGIN
  SELECT * INTO i FROM ids;
  PERFORM auth.set_test_claims(i.pending_id);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.profiles (id, username, full_name) VALUES (i.pending_id, 'acc_new_name', 'New Name')
  ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id, username = EXCLUDED.username, full_name = EXCLUDED.full_name;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = i.pending_id AND username = 'acc_new_name') THEN
    RAISE EXCEPTION 'a player could not save a username';
  END IF;

  v_err := NULL;
  BEGIN
    UPDATE public.profiles SET is_admin = true WHERE id = i.pending_id;
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF v_err IS NULL OR v_err LIKE '%recursion%' THEN
    RAISE EXCEPTION 'a player making themself admin was not refused: %', COALESCE(v_err, 'it ran');
  END IF;

  UPDATE public.profiles SET username = 'taken_over' WHERE id = i.member_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 0 THEN RAISE EXCEPTION 'a player changed the profile of someone else'; END IF;
  RESET ROLE;

  -- An admin saves a name and stays admin.
  PERFORM auth.set_test_claims(i.admin_id);
  SET LOCAL ROLE authenticated;
  UPDATE public.profiles SET full_name = 'Access Admin' WHERE id = i.admin_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 OR public.current_user_is_admin() IS NOT TRUE THEN RAISE EXCEPTION 'an admin could not save a profile'; END IF;
  RESET ROLE;
END $$;

-- A whole game, scored by a member who sends false times with every write.
DO $$
DECLARE i record; v_game uuid; v_row record; c_old constant timestamptz := '2001-01-01';
BEGIN
  SELECT * INTO i FROM ids;
  INSERT INTO public.matches (id, team1_id, team2_id, season_id, round_number, iscompleted)
  VALUES ('00000000-0000-0000-0000-0000acce0032', i.team1_id, i.team2_id, i.season_open, 2, false);
  PERFORM auth.set_test_claims(i.member_id);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.games (match_id, game_number, created_at, started_at, updated_at, completed_at)
  VALUES ('00000000-0000-0000-0000-0000acce0032', 1, c_old, c_old, c_old, c_old) RETURNING id INTO v_game;
  SELECT * INTO v_row FROM public.games WHERE id = v_game;
  IF v_row.created_at <> now() OR v_row.started_at <> now() OR v_row.updated_at <> now() OR v_row.completed_at IS NOT NULL THEN
    RAISE EXCEPTION 'a new game carried its own times: %', v_row;
  END IF;

  INSERT INTO public.game_players (game_id, team_id, player_id, slot, created_at) VALUES (v_game, i.team1_id, i.p_active, 1, c_old);
  INSERT INTO public.match_rounds (match_id, game_id, round_number, team1_score, team2_score, entered_by_user_id, created_at) VALUES
    ('00000000-0000-0000-0000-0000acce0032', v_game, 1, 12, 0, i.member_id, c_old),
    ('00000000-0000-0000-0000-0000acce0032', v_game, 2, 9, 0, i.member_id, c_old);
  IF EXISTS (SELECT 1 FROM public.match_rounds WHERE game_id = v_game AND (created_at <> now() OR winner_team IS DISTINCT FROM 1 OR net_points = 0))
     OR EXISTS (SELECT 1 FROM public.game_players WHERE game_id = v_game AND created_at <> now()) THEN
    RAISE EXCEPTION 'a round or a line-up was backdated, or lost its worked-out result';
  END IF;

  UPDATE public.games SET status = 'completed', winner_team_id = i.team1_id, team1_score = 21, team2_score = 0,
    started_at = c_old, updated_at = c_old, completed_at = c_old WHERE id = v_game;
  SELECT * INTO v_row FROM public.games WHERE id = v_game;
  IF v_row.status <> 'completed' OR v_row.started_at <> now() OR v_row.updated_at <> now() OR v_row.completed_at IS DISTINCT FROM now() THEN
    RAISE EXCEPTION 'a finished game carried its own times: %', v_row;
  END IF;
  UPDATE public.games SET status = 'in_progress', winner_team_id = NULL WHERE id = v_game;
  SELECT * INTO v_row FROM public.games WHERE id = v_game;
  IF v_row.status <> 'in_progress' OR v_row.completed_at IS NOT NULL THEN RAISE EXCEPTION 'a reopened game kept its end time'; END IF;
  RESET ROLE;
END $$;

-- A person who only asked to join cannot send a request for the team.
DO $$
DECLARE i record;
BEGIN
  SELECT * INTO i FROM ids;
  INSERT INTO public.team_memberships (user_id, team_id, is_approved) VALUES (i.pending_id, i.team1_id, false) ON CONFLICT DO NOTHING;
  PERFORM auth.set_test_claims(i.pending_id);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.team_requests (team_id, request_type, submitted_by) VALUES (i.team1_id, 'TIME_CHANGE', i.pending_id);
    RAISE EXCEPTION 'a pending member sent a team request';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;
  DELETE FROM public.team_memberships WHERE user_id = i.pending_id;
END $$;

-- ── 3. Announcements come from admins ────────────────────────────────────────
DO $$
DECLARE i record; v_n integer;
BEGIN
  SELECT * INTO i FROM ids;
  PERFORM auth.set_test_claims(i.member_id);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.messages (user_id, username, content, category) VALUES (i.member_id, 'x', 'fake', 'Announcement');
    RAISE EXCEPTION 'a player posted an announcement';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.messages SET category = 'Announcement' WHERE user_id = i.member_id;
    RAISE EXCEPTION 'a player turned a message into an announcement';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;
  PERFORM auth.set_test_claims(i.admin_id);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.messages (user_id, username, content, category) VALUES (i.admin_id, 'x', 'real', 'Announcement');
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RESET ROLE;
  IF v_n <> 1 THEN RAISE EXCEPTION 'an admin could not post an announcement'; END IF;
END $$;

-- ── 4. Join requests ─────────────────────────────────────────────────────────
DO $$
DECLARE i record; v_n integer; v_row record;
BEGIN
  SELECT * INTO i FROM ids;
  PERFORM auth.set_test_claims(i.pending_id);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.team_memberships (user_id, team_id, is_approved, joined_at)
  VALUES (i.pending_id, i.team1_id, false, '2020-01-01');
  SELECT * INTO v_row FROM public.team_memberships WHERE user_id = i.pending_id;
  IF v_row.joined_at IS DISTINCT FROM now() THEN RAISE EXCEPTION 'a join request was backdated'; END IF;
  UPDATE public.team_memberships SET joined_at = '2020-01-01' WHERE user_id = i.pending_id;
  SELECT * INTO v_row FROM public.team_memberships WHERE user_id = i.pending_id;
  IF v_row.joined_at IS DISTINCT FROM now() THEN RAISE EXCEPTION 'a join request was backdated later'; END IF;
  BEGIN
    UPDATE public.team_memberships SET rejected_at = now() WHERE user_id = i.pending_id;
    RAISE EXCEPTION 'a person hid their own join request';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  -- Asking is not being on the team: no season answer from a pending person.
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.season_team_participation (season_id, team_id, status, submitted_by)
    VALUES (i.season_open, i.team1_id, 'NOT_PLAYING', i.pending_id);
    RAISE EXCEPTION 'a pending person answered for a team';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  -- A teammate sees the approved member (itself), not the pending request.
  PERFORM auth.set_test_claims(i.member_id);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_n FROM public.team_memberships WHERE team_id = i.team1_id;
  RESET ROLE;
  IF v_n <> 1 THEN RAISE EXCEPTION 'a teammate reads % membership rows, expected 1', v_n; END IF;

  -- The admin declines, then the person asks again: the app's own two writes.
  PERFORM auth.set_test_claims(i.admin_id);
  SET LOCAL ROLE authenticated;
  UPDATE public.team_memberships SET is_approved = false, rejected_at = now(), rejected_by = i.admin_id,
    approved_at = NULL, approved_by = NULL WHERE user_id = i.pending_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RESET ROLE;
  IF v_n <> 1 THEN RAISE EXCEPTION 'an admin could not decline'; END IF;
  PERFORM auth.set_test_claims(i.pending_id);
  SET LOCAL ROLE authenticated;
  UPDATE public.team_memberships SET team_id = i.team2_id, is_approved = false, approved_by = NULL, approved_at = NULL,
    rejected_at = NULL, rejected_by = NULL, joined_at = now() WHERE user_id = i.pending_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RESET ROLE;
  IF v_n <> 1 THEN RAISE EXCEPTION 'a declined person could not ask again'; END IF;
END $$;

-- ── 5. Season confirmation ───────────────────────────────────────────────────
DO $$
DECLARE i record;
BEGIN
  SELECT * INTO i FROM ids;
  PERFORM auth.set_test_claims(i.member_id);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.season_team_participation (season_id, team_id, status, submitted_by)
    VALUES (i.season_old, i.team1_id, 'PLAYING', i.member_id);
    RAISE EXCEPTION 'a member answered for a closed season';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.season_team_participation (season_id, team_id, status, submitted_by, updated_at)
  VALUES (i.season_open, i.team1_id, 'PLAYING', i.member_id, '2020-01-01');
  IF NOT EXISTS (SELECT 1 FROM public.season_team_participation WHERE season_id = i.season_open AND updated_at = now()) THEN
    RAISE EXCEPTION 'a participation date was chosen by the member';
  END IF;
  RESET ROLE;
END $$;

-- ── 6. Live scoring ──────────────────────────────────────────────────────────
DO $$
DECLARE i record; v_game uuid; v_n integer; v_res jsonb;
BEGIN
  SELECT * INTO i FROM ids;
  PERFORM auth.set_test_claims(i.member_id);
  SET LOCAL ROLE authenticated;
  v_res := public.start_game_with_roster(i.match_id, 1, i.team1_id, ARRAY[i.p_left_played], i.team2_id, ARRAY[i.p_other]);
  v_game := (v_res ->> 'game_id')::uuid;

  -- Before the first round the line-up is still open.
  PERFORM public.start_game_with_roster(i.match_id, 1, i.team1_id, ARRAY[i.p_left_played], i.team2_id, ARRAY[i.p_other]);

  -- A win with no rounds behind it is refused, by update and by insert.
  BEGIN
    UPDATE public.games SET status = 'completed', winner_team_id = i.team1_id, team1_score = 21, team2_score = 0 WHERE id = v_game;
    RAISE EXCEPTION 'reached';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'The saved rounds do not add up%' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.games (match_id, game_number, status, winner_team_id, team1_score, team2_score)
    VALUES (i.match_id, 2, 'completed', i.team1_id, 21, 0);
    RAISE EXCEPTION 'reached';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'The saved rounds do not add up%' THEN RAISE; END IF;
  END;

  INSERT INTO public.match_rounds (match_id, game_id, round_number, team1_score, team2_score, entered_by_user_id) VALUES
    (i.match_id, v_game, 1, 12, 1, i.member_id), (i.match_id, v_game, 2, 9, 0, i.member_id);

  -- 20-0 is not a win yet.
  BEGIN
    UPDATE public.games SET status = 'completed', winner_team_id = i.team1_id, team1_score = 20, team2_score = 0 WHERE id = v_game;
    RAISE EXCEPTION 'reached';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'The saved rounds do not add up%' THEN RAISE; END IF;
  END;
  INSERT INTO public.match_rounds (match_id, game_id, round_number, team1_score, team2_score, entered_by_user_id)
  VALUES (i.match_id, v_game, 3, 1, 0, i.member_id);

  -- The wrong winner is refused; the real result is saved.
  BEGIN
    UPDATE public.games SET status = 'completed', winner_team_id = i.team2_id, team1_score = 21, team2_score = 0 WHERE id = v_game;
    RAISE EXCEPTION 'reached';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'The saved rounds do not add up%' THEN RAISE; END IF;
  END;
  UPDATE public.games SET status = 'completed', winner_team_id = i.team1_id, team1_score = 21, team2_score = 0 WHERE id = v_game;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'a member could not end a real game'; END IF;

  -- So are its rounds, until the game is reopened.
  DELETE FROM public.match_rounds WHERE game_id = v_game AND round_number = 3;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 0 THEN RAISE EXCEPTION 'a member undid a round of a finished game'; END IF;
  BEGIN
    INSERT INTO public.match_rounds (match_id, game_id, round_number, team1_score, team2_score, entered_by_user_id)
    VALUES (i.match_id, v_game, 4, 0, 12, i.member_id);
    RAISE EXCEPTION 'a member added a round to a finished game';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- The line-up of a played game is closed: by Start Game and by direct write.
  v_res := public.start_game_with_roster(i.match_id, 1, i.team1_id, ARRAY[i.p_active], i.team2_id, ARRAY[i.p_other]);
  IF (v_res ->> 'game_id')::uuid IS DISTINCT FROM v_game OR (v_res ->> 'created')::boolean THEN
    RAISE EXCEPTION 'a repeated Start Game should return the same game, got %', v_res;
  END IF;
  DELETE FROM public.game_players WHERE game_id = v_game;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 0 THEN RAISE EXCEPTION 'a member deleted a played line-up'; END IF;
  BEGIN
    INSERT INTO public.game_players (game_id, team_id, player_id, slot) VALUES (v_game, i.team1_id, i.p_active, 2);
    RAISE EXCEPTION 'a member added a player to a played game';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF (SELECT array_agg(player_id) FROM public.game_players WHERE game_id = v_game AND team_id = i.team1_id) IS DISTINCT FROM ARRAY[i.p_left_played] THEN
    RAISE EXCEPTION 'the played line-up changed';
  END IF;
  -- Reopen, undo, score again, end again: the normal fix for a wrong tap.
  UPDATE public.games SET status = 'in_progress', winner_team_id = NULL, completed_at = NULL WHERE id = v_game;
  DELETE FROM public.match_rounds WHERE game_id = v_game AND round_number = 3;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'a member could not undo after a reopen'; END IF;
  INSERT INTO public.match_rounds (match_id, game_id, round_number, team1_score, team2_score, entered_by_user_id)
  VALUES (i.match_id, v_game, 3, 3, 0, i.member_id);
  UPDATE public.games SET status = 'completed', winner_team_id = i.team1_id, team1_score = 23, team2_score = 0 WHERE id = v_game;
  RESET ROLE;

  -- An admin may still correct the winner by hand.
  PERFORM auth.set_test_claims(i.admin_id);
  SET LOCAL ROLE authenticated;
  UPDATE public.games SET winner_team_id = i.team2_id, team1_score = 0, team2_score = 21 WHERE id = v_game;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RESET ROLE;
  IF v_n <> 1 THEN RAISE EXCEPTION 'an admin could not correct a game'; END IF;
END $$;

-- ── 7. What a visitor reads ──────────────────────────────────────────────────
DO $$
DECLARE i record; v_txt text; v_n integer;
BEGIN
  SELECT * INTO i FROM ids;
  PERFORM auth.set_test_claims(NULL);
  SET LOCAL ROLE anon;
  SELECT string_agg(display_name, ',' ORDER BY display_name) INTO v_txt FROM public.team_players WHERE team_id = i.team1_id;
  IF v_txt IS DISTINCT FROM 'Active,Left Played' THEN RAISE EXCEPTION 'visitor reads players: %', v_txt; END IF;

  SELECT string_agg(badge_type::text, ',' ORDER BY badge_type::text) INTO v_txt FROM public.team_badge_events WHERE team_id = i.team1_id;
  IF v_txt IS DISTINCT FROM 'broom_crew,recreational_champion' THEN RAISE EXCEPTION 'visitor reads badges: %', v_txt; END IF;

  SELECT (SELECT count(*) FROM public.challonge_fallback_config) + (SELECT count(*) FROM public.challonge_fallback_brackets) INTO v_n;
  IF v_n <> 0 THEN RAISE EXCEPTION 'visitor reads the fallback while it is off'; END IF;

  SELECT string_agg(headline, ',') INTO v_txt FROM public.recap_edition_versions WHERE edition_id = i.edition_id;
  IF v_txt IS DISTINCT FROM 'Live' THEN RAISE EXCEPTION 'visitor reads recap versions: %', v_txt; END IF;

  SELECT string_agg(name, ',') INTO v_txt FROM storage.objects WHERE bucket_id = 'recap-graphics';
  IF v_txt IS DISTINCT FROM 'access-open/week-1-a.png' THEN RAISE EXCEPTION 'visitor reads recap graphics: %', v_txt; END IF;
  RESET ROLE;

  UPDATE public.challonge_fallback_config SET enabled = true;
  SET LOCAL ROLE anon;
  SELECT (SELECT count(*) FROM public.challonge_fallback_config) + (SELECT count(*) FROM public.challonge_fallback_brackets) INTO v_n;
  RESET ROLE;
  IF v_n <> 2 THEN RAISE EXCEPTION 'visitor cannot read the fallback while it is on'; END IF;

  -- An admin reads drafts (the recap editor saves one and gets it back).
  PERFORM auth.set_test_claims(i.admin_id);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.recap_edition_versions (edition_id, facts, headline, caption, caption_source)
  VALUES (i.edition_id, '{}', 'Fix', 'c', 'manual') RETURNING headline INTO v_txt;
  SELECT count(*) INTO v_n FROM public.recap_edition_versions WHERE edition_id = i.edition_id;
  RESET ROLE;
  IF v_n <> 3 THEN RAISE EXCEPTION 'admin reads % recap versions, expected 3', v_n; END IF;

END $$;

-- ── 8. Direct reads show what the pages show (scan of 2026-12-28) ────────────
DO $$
DECLARE
  i record; v_n integer; v_txt text; v_weight numeric; v_role text;
  c_shown constant uuid := '00000000-0000-0000-0000-0000acce0071';
  c_hidden constant uuid := '00000000-0000-0000-0000-0000acce0072';
  c_done constant uuid := '00000000-0000-0000-0000-0000acce0033';
BEGIN
  SELECT * INTO i FROM ids;
  -- An insert trigger writes the first weight; the hidden one also gets a real,
  -- positive weight, so only its display name hides it (as on the live site).
  INSERT INTO public.divisions (id, name, display_division, division_weight) VALUES
    (c_shown, 'Access Shown', 'Competitive', 0.9), (c_hidden, 'Access Gone', 'Hidden', 0.6);
  -- 0.8 at the match date, 0.9 today: a visitor who loses the history gets 0.9.
  UPDATE public.division_weight_history SET valid_from = '2020-01-01', weight = 0.8 WHERE division_id IN (c_shown, c_hidden);
  UPDATE public.teams SET division_id = c_shown WHERE id = i.team1_id;
  UPDATE public.teams SET division_id = c_hidden WHERE id = i.team2_id;
  INSERT INTO public.matches (id, team1_id, team2_id, season_id, round_number, iscompleted, date, team1_game_wins, team2_game_wins, winner_id, loser_id)
  VALUES (c_done, i.team1_id, i.team2_id, i.season_open, 3, true, '2026-06-05', 2, 0, i.team1_id, i.team2_id);
  -- The hosted database grants these by default; the CI stand-in does not.
  FOR v_txt IN SELECT c.relname FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace
    AND c.relkind IN ('r', 'v') AND c.relname <> 'team_season_opt_out' LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', v_txt);
  END LOOP;
  -- The hosted database has this rule; a rebuilt one does not.
  CREATE POLICY "test: public read of divisions" ON public.divisions FOR SELECT USING (true);

  -- Weights: visitors read the shown division only; an admin reads both.
  PERFORM auth.set_test_claims(NULL);
  SET LOCAL ROLE anon;
  SELECT string_agg(division_id::text, ',') INTO v_txt FROM public.division_weight_history WHERE division_id IN (c_shown, c_hidden);
  IF v_txt IS DISTINCT FROM c_shown::text THEN RAISE EXCEPTION 'visitor reads weights over time of: %', v_txt; END IF;
  SELECT opp_weight INTO v_weight FROM public.v_power_score_team_matches_rated WHERE match_id = c_done AND team_id = i.team2_id;
  IF v_weight IS DISTINCT FROM 0.8 THEN RAISE EXCEPTION 'a visitor''s Power Score uses weight %, expected 0.8', v_weight; END IF;
  RESET ROLE;
  PERFORM auth.set_test_claims(i.admin_id);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_n FROM public.division_weight_history WHERE division_id IN (c_shown, c_hidden);
  RESET ROLE;
  IF v_n <> 2 THEN RAISE EXCEPTION 'admin reads % weights, expected 2', v_n; END IF;

  -- Reactions: signed-in people only, like the messages they belong to.
  PERFORM auth.set_test_claims(NULL);
  SET LOCAL ROLE anon;
  SELECT count(*) INTO v_n FROM public.message_reactions;
  RESET ROLE;
  IF v_n <> 0 THEN RAISE EXCEPTION 'visitor reads % message reactions', v_n; END IF;
  PERFORM auth.set_test_claims(i.pending_id);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_n FROM public.message_reactions WHERE user_id = i.member_id;
  RESET ROLE;
  IF v_n <> 1 THEN RAISE EXCEPTION 'a signed-in person reads % reactions, expected 1', v_n; END IF;

  -- Before the opt-out everybody reads the history of the two teams.
  PERFORM auth.set_test_claims(NULL);
  SET LOCAL ROLE anon;
  SELECT count(*) INTO v_n FROM public.get_opponent_match_history(i.team1_id, i.team2_id);
  RESET ROLE;
  IF v_n <> 1 THEN RAISE EXCEPTION 'visitor reads % history rows, expected 1', v_n; END IF;

  INSERT INTO public.team_season_opt_out (team_id, season_id) VALUES (i.team2_id, i.season_open);
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.proname = 'is_team_opted_out_active' AND n.nspname <> 'private') THEN
    RAISE EXCEPTION 'the opt-out check is a web endpoint again';
  END IF;
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    PERFORM auth.set_test_claims(CASE v_role WHEN 'anon' THEN NULL ELSE i.member_id END);
    EXECUTE format('SET LOCAL ROLE %I', v_role);
    SELECT string_agg(name, ',') INTO v_txt FROM public.teams WHERE id IN (i.team1_id, i.team2_id);
    IF v_txt IS DISTINCT FROM 'Access Team 1' THEN RAISE EXCEPTION '% reads teams: %', v_role, v_txt; END IF;
    SELECT count(*) INTO v_n FROM public.get_opponent_match_history(i.team1_id, i.team2_id);
    IF v_n <> 0 THEN RAISE EXCEPTION '% reads the match history of a team that opted out', v_role; END IF;
    BEGIN
      SELECT count(*) INTO v_n FROM public.team_season_opt_out;
      RAISE EXCEPTION '% reads the opt-out list', v_role;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    RESET ROLE;
  END LOOP;

  RAISE NOTICE 'access_rules smoke test passed';
END $$;

ROLLBACK;
