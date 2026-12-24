-- Close the access gaps found by the 2026-12-24 security scan.
-- Plain-English notes: docs/RLS_NOTES.md, "Security scan fixes (2026-12-24)".

-- ---------------------------------------------------------------------------
-- 1. A signed-in account with no profiles row is NOT an admin.
--    The live function answered NULL for it, and "IF NOT NULL" does not raise,
--    so 20 admin-only actions let it in. Now it answers false.
--    With no session at all (SQL editor, cron, service role) it still answers
--    NULL, as it does live today: owner scripts and "make this person an
--    admin" in the SQL editor depend on that. No signed-out visitor can call
--    the guarded functions (no anon grant).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN NULL
    ELSE COALESCE((SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid()), false)
  END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Times are set by the server, never by the browser.
--    Runs as the caller, so current_user is the API role. Owner scripts and
--    the service role are left alone. TG_ARGV names the columns to pin.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pin_client_timestamps()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_col text;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  FOREACH v_col IN ARRAY TG_ARGV LOOP
    IF TG_OP = 'INSERT' THEN
      NEW := jsonb_populate_record(NEW, jsonb_build_object(v_col, now()));
    ELSE
      NEW := jsonb_populate_record(NEW, jsonb_build_object(v_col, to_jsonb(OLD) -> v_col));
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.pin_client_timestamps() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.blind_draw_signups;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT ON public.blind_draw_signups
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.match_comments;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.match_comments
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.team_requests;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.team_requests
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.season_team_participation;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT ON public.season_team_participation
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at', 'updated_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.team_memberships;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT ON public.team_memberships
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('joined_at');

-- Messages also carry an "edited" mark. A text change marks the message as
-- edited; nothing else may move the mark or the times.
CREATE OR REPLACE FUNCTION public.pin_message_history()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.updated_at := now();
    NEW.is_edited := false;
  ELSE
    NEW.created_at := OLD.created_at;
    IF NEW.content IS DISTINCT FROM OLD.content THEN
      NEW.updated_at := now();
      NEW.is_edited := true;
    ELSE
      NEW.updated_at := OLD.updated_at;
      NEW.is_edited := OLD.is_edited;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.pin_message_history() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS pin_message_history ON public.messages;
CREATE TRIGGER pin_message_history BEFORE INSERT OR UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.pin_message_history();

-- ---------------------------------------------------------------------------
-- 3. Only an admin posts an announcement.
--    Rules are OR-ed, so an old loose rule would undo a new strict one. The
--    "old" rules dropped here and below are not on the live database, but a
--    database rebuilt from this folder still has them.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can create messages for their teams" ON public.messages;
DROP POLICY IF EXISTS "Authenticated can insert messages" ON public.messages;
CREATE POLICY "Authenticated can insert messages" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (
      COALESCE(category, 'General') IN ('General', 'Question', 'Event', 'Other')
      OR (SELECT public.current_user_is_admin())
    )
  );

DROP POLICY IF EXISTS "Users can update their own messages" ON public.messages;
CREATE POLICY "Users can update their own messages" ON public.messages
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (
      COALESCE(category, 'General') IN ('General', 'Question', 'Event', 'Other')
      OR (SELECT public.current_user_is_admin())
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Join requests: teammates see approved members only, and only an admin
--    declines a request.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Team members can read team memberships" ON public.team_memberships;
DROP POLICY IF EXISTS "Users can create memberships" ON public.team_memberships;
DROP POLICY IF EXISTS "Users and admins can view memberships" ON public.team_memberships;
CREATE POLICY "Users and admins can view memberships" ON public.team_memberships
  FOR SELECT
  USING (
    (SELECT public.current_user_is_admin())
    OR (SELECT auth.uid()) = user_id
    OR (is_approved = true AND public.user_is_team_member((SELECT auth.uid()), team_id))
  );

DROP POLICY IF EXISTS "Users can create their membership" ON public.team_memberships;
CREATE POLICY "Users can create their membership" ON public.team_memberships
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND is_approved = false
    AND approved_by IS NULL AND approved_at IS NULL
    AND rejected_by IS NULL AND rejected_at IS NULL
  );

CREATE OR REPLACE FUNCTION public.prevent_team_membership_reassignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Admins may reassign / approve freely.
  IF public.current_user_is_admin() THEN
    RETURN NEW;
  END IF;

  -- A declined request is not a membership: the person was never on that team.
  -- The app puts the join form back underneath the "Request declined" card, and
  -- re-aiming this row is how they use it.
  IF NEW.team_id IS DISTINCT FROM OLD.team_id
     AND NOT (OLD.rejected_at IS NOT NULL AND OLD.is_approved = false) THEN
    RAISE EXCEPTION 'team_id cannot be changed on an existing membership'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'user_id cannot be changed on an existing membership'
      USING ERRCODE = '42501';
  END IF;

  -- Non-admins may never flip approval state or set approver metadata.
  IF NEW.is_approved IS DISTINCT FROM OLD.is_approved
     OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
     OR NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
    RAISE EXCEPTION 'approval fields can only be modified by an admin'
      USING ERRCODE = '42501';
  END IF;

  -- Signed-in people only, so owner scripts keep working.
  IF auth.uid() IS NOT NULL THEN
    -- A person may clear a decline (that is how they ask again) but not write
    -- one: a declined row leaves the admin's list of requests.
    IF (NEW.rejected_at IS NOT NULL AND NEW.rejected_at IS DISTINCT FROM OLD.rejected_at)
       OR (NEW.rejected_by IS NOT NULL AND NEW.rejected_by IS DISTINCT FROM OLD.rejected_by) THEN
      RAISE EXCEPTION 'only an admin can decline a request'
        USING ERRCODE = '42501';
    END IF;

    -- The request date moves only when the person really asks again.
    IF OLD.rejected_at IS NOT NULL AND NEW.rejected_at IS NULL THEN
      NEW.joined_at := now();
    ELSE
      NEW.joined_at := OLD.joined_at;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Season confirmation: a team member answers only for the season that is
--    open for answers. Admins may still correct any season.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can insert participation" ON public.season_team_participation;
DROP POLICY IF EXISTS "Authenticated team members can submit participation"
  ON public.season_team_participation;
CREATE POLICY "Authenticated team members can submit participation"
  ON public.season_team_participation
  FOR INSERT TO authenticated
  WITH CHECK (
    submitted_by = (SELECT auth.uid())
    AND (
      (SELECT public.current_user_is_admin())
      OR (
        EXISTS (
          SELECT 1 FROM public.team_memberships tm
          WHERE tm.user_id = (SELECT auth.uid())
            AND tm.team_id = season_team_participation.team_id
            AND tm.is_approved = true
        )
        AND EXISTS (
          SELECT 1 FROM public.seasons s
          WHERE s.id = season_team_participation.season_id
            AND s.is_active AND s.confirmation_open
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Public reads match what the pages show.
-- ---------------------------------------------------------------------------
-- An inactive player stays readable once recorded in a game: the public
-- player stats join this table, and those games really happened.
DROP POLICY IF EXISTS "Public read team_players" ON public.team_players;
CREATE POLICY "Public read team_players" ON public.team_players
  FOR SELECT
  USING (
    is_active
    OR (SELECT public.current_user_is_admin())
    OR public.user_is_team_member((SELECT auth.uid()), team_id)
    OR EXISTS (SELECT 1 FROM public.game_players gp WHERE gp.player_id = team_players.id)
    OR EXISTS (SELECT 1 FROM public.match_rounds r WHERE r.team1_thrower_id = team_players.id)
    OR EXISTS (SELECT 1 FROM public.match_rounds r WHERE r.team2_thrower_id = team_players.id)
  );

-- Same rule as TeamBadgeService: active badges, plus every championship.
DROP POLICY IF EXISTS "All users can view team badges" ON public.team_badge_events;
CREATE POLICY "All users can view team badges" ON public.team_badge_events
  FOR SELECT
  USING (
    is_active
    OR badge_type IN ('recreational_champion', 'intermediate_champion', 'competitive_champion')
    OR (SELECT public.current_user_is_admin())
  );

DROP POLICY IF EXISTS "Anyone can view challonge fallback config" ON public.challonge_fallback_config;
CREATE POLICY "Anyone can view challonge fallback config" ON public.challonge_fallback_config
  FOR SELECT
  USING (enabled OR (SELECT public.current_user_is_admin()));

DROP POLICY IF EXISTS "Anyone can view challonge fallback brackets" ON public.challonge_fallback_brackets;
CREATE POLICY "Anyone can view challonge fallback brackets" ON public.challonge_fallback_brackets
  FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.challonge_fallback_config c WHERE c.enabled)
    OR (SELECT public.current_user_is_admin())
  );

-- Visitors read the one version that is published. Admins read drafts too:
-- saving a draft returns the saved row, so the editor needs this.
DROP POLICY IF EXISTS "Anyone can read published recap versions" ON public.recap_edition_versions;
CREATE POLICY "Anyone can read published recap versions" ON public.recap_edition_versions
  FOR SELECT TO anon, authenticated
  USING (
    (SELECT public.current_user_is_admin())
    OR EXISTS (
      SELECT 1 FROM public.recap_editions e
      WHERE e.id = recap_edition_versions.edition_id
        AND e.status = 'published'
        AND e.published_version_id = recap_edition_versions.id
    )
  );

DROP POLICY IF EXISTS "Anyone can view recap graphics" ON storage.objects;
CREATE POLICY "Anyone can view recap graphics" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'recap-graphics'
    AND (
      (SELECT public.current_user_is_admin())
      OR EXISTS (
        SELECT 1
        FROM public.recap_editions e
        JOIN public.recap_edition_versions v ON v.id = e.published_version_id
        WHERE e.status = 'published'
          AND right(v.graphic_url, length(objects.name) + 1) = '/' || objects.name
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 7. Live scoring.
-- ---------------------------------------------------------------------------
-- A team member ends a game only with the score its saved rounds add up to.
-- Admins may still set a result by hand (score corrections). The numbers are
-- DEFAULT_GAME_RULES in src/utils/liveScoring/rules.ts: first to 21, win by 2.
CREATE OR REPLACE FUNCTION public.enforce_scored_game_result()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_t1 integer;
  v_t2 integer;
  v_winner uuid;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated')
     OR NEW.status IS DISTINCT FROM 'completed'
     OR public.current_user_is_admin() THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(sum(r.net_points) FILTER (WHERE r.winner_team = 1), 0),
         COALESCE(sum(r.net_points) FILTER (WHERE r.winner_team = 2), 0)
  INTO v_t1, v_t2
  FROM public.match_rounds r
  WHERE r.game_id = NEW.id;

  SELECT CASE
    WHEN v_t1 >= 21 AND v_t1 - v_t2 >= 2 THEN m.team1_id
    WHEN v_t2 >= 21 AND v_t2 - v_t1 >= 2 THEN m.team2_id
  END
  INTO v_winner
  FROM public.matches m
  WHERE m.id = NEW.match_id;

  IF v_winner IS NULL
     OR NEW.winner_team_id IS DISTINCT FROM v_winner
     OR NEW.team1_score IS DISTINCT FROM v_t1
     OR NEW.team2_score IS DISTINCT FROM v_t2 THEN
    RAISE EXCEPTION 'The saved rounds do not add up to this result. Refresh the page, check the score, then end the game again.'
      USING HINT = 'user-visible';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_scored_game_result() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_scored_game_result ON public.games;
CREATE TRIGGER enforce_scored_game_result BEFORE INSERT OR UPDATE ON public.games
  FOR EACH ROW EXECUTE FUNCTION public.enforce_scored_game_result();

-- The rounds of a finished game are closed too, or the saved result and the
-- rounds behind it could drift apart. Reopen the game to change them.
DROP POLICY IF EXISTS "Scorers insert rounds" ON public.match_rounds;
CREATE POLICY "Scorers insert rounds" ON public.match_rounds
  FOR INSERT TO authenticated
  WITH CHECK (
    entered_by_user_id = (SELECT auth.uid())
    AND public.user_can_score_match(match_id)
    AND (
      (SELECT public.current_user_is_admin())
      OR EXISTS (
        SELECT 1 FROM public.games g
        WHERE g.id = match_rounds.game_id AND g.status <> 'completed'
      )
    )
  );

DROP POLICY IF EXISTS "Scorers delete last round" ON public.match_rounds;
CREATE POLICY "Scorers delete last round" ON public.match_rounds
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_is_admin())
    OR (
      public.user_can_score_match(match_id)
      AND EXISTS (
        SELECT 1 FROM public.games g
        WHERE g.id = match_rounds.game_id AND g.status <> 'completed'
      )
      AND round_number = (
        SELECT max(r.round_number) FROM public.match_rounds r
        WHERE r.game_id = match_rounds.game_id AND r.match_id = match_rounds.match_id
      )
    )
  );

-- A line-up is open until the first round is saved. After that, or once the
-- game is finished, only an admin changes it.
DROP POLICY IF EXISTS "Scorers insert game_players" ON public.game_players;
CREATE POLICY "Scorers insert game_players" ON public.game_players
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_user_is_admin())
    OR EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_players.game_id
        AND g.status <> 'completed'
        AND public.user_can_score_match(g.match_id)
        AND NOT EXISTS (SELECT 1 FROM public.match_rounds r WHERE r.game_id = g.id)
    )
  );

DROP POLICY IF EXISTS "Scorers delete game_players" ON public.game_players;
CREATE POLICY "Scorers delete game_players" ON public.game_players
  FOR DELETE TO authenticated
  USING (
    (SELECT public.current_user_is_admin())
    OR EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.id = game_players.game_id
        AND g.status <> 'completed'
        AND public.user_can_score_match(g.match_id)
        AND NOT EXISTS (SELECT 1 FROM public.match_rounds r WHERE r.game_id = g.id)
    )
  );

CREATE OR REPLACE FUNCTION public.start_game_with_roster(p_match_id uuid, p_game_number integer, p_team1_id uuid, p_team1_player_ids uuid[], p_team2_id uuid, p_team2_player_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_game_id uuid;
  v_created boolean := true;
BEGIN
  -- Take the lock BEFORE reading anything from the match, the way
  -- finalize_live_match does. user_can_score_match requires the match to be
  -- unfinished, and checking that outside the lock leaves a window: a scorer
  -- passes the check while a finalize is in flight, blocks here, the finalize
  -- commits iscompleted, and the scorer then inserts an in-progress game into
  -- a match that is now complete. This function is SECURITY DEFINER, so the
  -- "Scorers insert games" RLS policy never runs to catch it. That phantom
  -- in-progress game is the state 20260708120000 had to clean up once already.
  PERFORM 1 FROM public.matches WHERE id = p_match_id FOR UPDATE;

  -- PERFORM sets FOUND, and without this the function would fall through to
  -- the insert and fail on games_match_id_fkey -- a 23503 that the client
  -- describes as "this is still linked to other records", which says nothing
  -- about a match that does not exist. Deliberately not user-visible: the id
  -- is internal, the way finalize_live_match's own 'Match not found' is.
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match not found: %', p_match_id;
  END IF;

  IF public.user_can_score_match(p_match_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'Not authorized to score this match' USING HINT = 'user-visible';
  END IF;

  -- Two slots a side, matching the game_players slot CHECK and the client's
  -- MAX_PLAYERS_PER_SIDE. Caught here so a bad call cannot half-write.
  IF coalesce(array_length(p_team1_player_ids, 1), 0) > 2
     OR coalesce(array_length(p_team2_player_ids, 1), 0) > 2 THEN
    RAISE EXCEPTION 'A team can have at most 2 players in a game'
      USING HINT = 'user-visible';
  END IF;

  INSERT INTO public.games (match_id, game_number)
  VALUES (p_match_id, p_game_number)
  ON CONFLICT (match_id, game_number) DO NOTHING
  RETURNING id INTO v_game_id;

  -- Already started: return the existing row rather than failing, which is what
  -- createGame's own 23505 handler did in JS. Two scorers tapping Start Game at
  -- once both land in the same game.
  IF v_game_id IS NULL THEN
    v_created := false;
    SELECT id INTO v_game_id
    FROM public.games
    WHERE match_id = p_match_id AND game_number = p_game_number;
  END IF;

  IF v_game_id IS NULL THEN
    RAISE EXCEPTION 'Could not start game % for match %', p_game_number, p_match_id;
  END IF;

  -- The line-up is open until the first round is saved. After that, or once
  -- the game is finished, a late or repeated Start Game must not rewrite who
  -- played. The game is returned as it stands. An admin may still change it.
  IF NOT v_created
     AND public.current_user_is_admin() IS NOT TRUE
     AND (
       EXISTS (SELECT 1 FROM public.games g WHERE g.id = v_game_id AND g.status = 'completed')
       OR EXISTS (SELECT 1 FROM public.match_rounds r WHERE r.game_id = v_game_id)
     ) THEN
    RETURN jsonb_build_object(
      'game_id', v_game_id,
      'game_number', p_game_number,
      'created', false
    );
  END IF;

  -- Replace rather than append, so a retry after a failed call is safe. Both
  -- sides go in the same statement pair inside this transaction: either both
  -- line-ups land or neither does.
  DELETE FROM public.game_players
  WHERE game_id = v_game_id AND team_id IN (p_team1_id, p_team2_id);

  INSERT INTO public.game_players (game_id, team_id, player_id, slot)
  SELECT v_game_id, p_team1_id, player_id, slot
  FROM unnest(p_team1_player_ids) WITH ORDINALITY AS t(player_id, slot)
  UNION ALL
  SELECT v_game_id, p_team2_id, player_id, slot
  FROM unnest(p_team2_player_ids) WITH ORDINALITY AS t(player_id, slot);

  RETURN jsonb_build_object(
    'game_id', v_game_id,
    'game_number', p_game_number,
    'created', v_created
  );
END;
$function$;