-- Close the access gaps from the 2026-12-28 security scan.
-- Tests: supabase/tests/access_rules.sql, section 8. Notes: docs/RLS_NOTES.md.

-- 1. Which team opted out is private. The table is for the service role only: no page
--    reads it. A rebuilt database still had the old "everyone can read" rule.
DROP POLICY IF EXISTS "Anyone can view team season opt outs" ON public.team_season_opt_out;
REVOKE ALL ON public.team_season_opt_out FROM PUBLIC, anon, authenticated;

--    The read rule on teams must still ask "did this team opt out?" for every visitor, so
--    visitors need EXECUTE. In public that also made it a web endpoint. The API does not
--    serve the private schema, and the rule follows the function when it moves.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated, service_role;
ALTER FUNCTION public.is_team_opted_out_active(uuid) SET SCHEMA private;

-- 2. The match history of two teams reads with the visitor's own rights, so the rule on
--    teams applies to it too. Every table it reads is public.
ALTER FUNCTION public.get_opponent_match_history(uuid, uuid) SECURITY INVOKER;

-- 3. Reactions are for the people who can read the message.
DROP POLICY IF EXISTS "Anyone can view reactions" ON public.message_reactions;
DROP POLICY IF EXISTS "Anyone can view message reactions" ON public.message_reactions;
DROP POLICY IF EXISTS "Signed-in users can view reactions" ON public.message_reactions;
CREATE POLICY "Signed-in users can view reactions" ON public.message_reactions
  FOR SELECT TO authenticated USING (true);

-- 4. Weights over time: visitors read the divisions that can rate an opponent (the Power
--    Score view uses no other). Hidden ones are for admins.
DROP POLICY IF EXISTS "Anyone can view division weight history" ON public.division_weight_history;
CREATE POLICY "Public can read rateable division weights" ON public.division_weight_history
  FOR SELECT TO anon, authenticated
  USING (division_id IN (SELECT id FROM public.v_division_rateable)
         OR (SELECT public.current_user_is_admin()));
