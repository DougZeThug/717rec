-- Three small gaps found next to the 2026-12-24 security scan (Doug: "fix all 3").
-- The third, recap share images, is the recap-image edge function and not SQL.

-- 1. Only an approved member can send a request for the team. A pending or
--    declined join request used to be enough.
DROP POLICY IF EXISTS "Team members can submit requests for their team" ON public.team_requests;
CREATE POLICY "Team members can submit requests for their team"
ON public.team_requests
FOR INSERT
TO authenticated
WITH CHECK (
  submitted_by = (SELECT auth.uid())
  AND status = 'PENDING'
  AND admin_notes IS NULL
  AND processed_by IS NULL
  AND processed_at IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.team_memberships tm
    WHERE tm.team_id = team_requests.team_id
      AND tm.user_id = (SELECT auth.uid())
      AND tm.is_approved = true
  )
);

-- 2. The server sets these times, not the browser. Same helper and same rule as
--    20261224172658: it acts on the API roles only. On an update the old time
--    comes back, and an updated_at trigger (it runs later, by name) sets now().
DROP TRIGGER IF EXISTS pin_client_timestamps ON public.team_requests;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.team_requests
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at', 'updated_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.match_reactions;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.match_reactions
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.message_reactions;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.message_reactions
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.profiles;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.team_players;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.team_players
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.game_players;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.game_players
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.match_rounds;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.match_rounds
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at');

DROP TRIGGER IF EXISTS pin_client_timestamps ON public.games;
CREATE TRIGGER pin_client_timestamps BEFORE INSERT OR UPDATE ON public.games
  FOR EACH ROW EXECUTE FUNCTION public.pin_client_timestamps('created_at', 'started_at', 'updated_at');

-- A game's end time follows its status: empty while it is played, the server's
-- time when it ends or its result is saved again.
CREATE OR REPLACE FUNCTION public.pin_game_completed_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM 'completed' THEN
    NEW.completed_at := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.completed_at := now();
  ELSIF OLD.status IS DISTINCT FROM 'completed'
     OR NEW.completed_at IS DISTINCT FROM OLD.completed_at THEN
    NEW.completed_at := now();
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.pin_game_completed_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS pin_game_completed_at ON public.games;
CREATE TRIGGER pin_game_completed_at BEFORE INSERT OR UPDATE ON public.games
  FOR EACH ROW EXECUTE FUNCTION public.pin_game_completed_at();

-- 3. Nobody could save a profile. The rule from 20260410152541 read profiles from
--    inside a profiles rule, and Postgres refuses that ("infinite recursion").
--    Same meaning, asked through current_user_is_admin(), which reads the value
--    from before the update: you change your own row, and never your admin flag.
--    prevent_admin_privilege_escalation() still refuses it as well.
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (
    id = (SELECT auth.uid())
    AND COALESCE(is_admin, false) = (SELECT public.current_user_is_admin())
  );