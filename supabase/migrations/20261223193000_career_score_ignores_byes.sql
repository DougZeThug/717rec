-- Career Power Score: a playoff bye no longer helps.
--
-- Doug's rule (2026-12-23): "No, stop counting byes", his answer to "Should a
-- playoff bye still help a team's Career Power Score?"
-- (docs/agents/LEAGUE_CONTEXT.md). This file is the SQL half of the change. The
-- app half is src/services/career/computeAllTeamsTotals.ts, and the two must
-- give the same number (B-35 in docs/product-description/bug-triage.md).
--
-- A bye is a playoff_matches row with a winner and one empty team slot. Nobody
-- played it. "Played" = both team ids are present, the same test as
-- src/utils/career/isPlayedPlayoffMatch.ts.
--
-- Changed, and nothing else: calculate_career_power_score(). Its body is copied
-- verbatim from 20261117120000, with one condition added to each of the two
-- playoff queries (the career playoff record, and the competitive playoff wins):
--   AND pm.team1_id IS NOT NULL AND pm.team2_id IS NOT NULL
-- resolve_division_bonus_weight() is not touched. This file needs the version
-- from 20261117120000 (NULL for an unknown division).
--
-- Numbers change: a team with a bye loses the points the bye gave. A read-only
-- check of the live data (2026-12-23) found 22 teams that move down, by 1.72 at
-- most, and none that moves up.
--
-- No table, view or stored number is written, and past seasons are not touched:
-- this score is worked out each time it is read. The King Slayer badges are not
-- re-checked here. No season was active on 2026-12-23, and then
-- recompute_kingslayer_badge() does nothing. The next season uses the new number
-- from its first match.
--
-- HAND-APPLY, DATABASE FIRST. A merged migration does not reach production.
-- Steps and the before/after check: docs/OPERATIONS.md section 6l.
--
-- Re-apply: this file is CREATE OR REPLACE, so running it again is safe. Running
-- an OLDER file that holds this function (20260310140000, 20260901120000,
-- 20260901173600, 20261117120000) brings the byes back. To go forward again, run
-- 20261117120000 first and then this file. Do NOT run this file alone after
-- revert_unrated_division_bonus.sql: that script brings back the 0.85 lookup, and
-- this body does not match it.
-- Revert: paste supabase/scripts/revert_career_score_byes.sql, then revert the
-- pull request.

CREATE OR REPLACE FUNCTION public.calculate_career_power_score(p_team_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_total_weighted_score numeric := 0;
  v_total_matches int := 0;
  v_base_career_score numeric;
  v_championship_bonus numeric := 0;
  v_runner_up_bonus numeric := 0;
  v_playoff_bonus numeric := 0;
  v_competitive_playoff_bonus numeric := 0;
  v_total_playoff_bonus numeric;
  v_bonus_cap numeric;
  v_max_bonus_weight numeric;
  v_playoff_weight numeric;
  v_team_division_weight numeric;
  v_career_playoff_wins int := 0;
  v_career_playoff_losses int := 0;
  v_competitive_playoff_wins int := 0;
  v_playoff_win_rate numeric;
  v_total_playoff_matches int;
  v_season_rec record;
  v_current_rec record;
  v_champ_rec record;
  v_div_weight numeric;
  v_current_season_id uuid;
BEGIN
  -- The team's current division weight. NULL means unrated: the team has no
  -- division, or its division has no weight. There is no default any more. A
  -- stored weight of 0 is a real 0 and stays 0. Matches CareerFetchService.ts:
  -- `teamData?.divisions?.division_weight ?? null`.
  SELECT d.division_weight INTO v_team_division_weight
  FROM public.teams t
  JOIN public.divisions d ON d.id = t.division_id
  WHERE t.id = p_team_id;

  SELECT id INTO v_current_season_id
  FROM public.seasons
  WHERE is_active = true
  LIMIT 1;

  -- Historical seasons, weighted by matches played. The current season is
  -- excluded because v_team_details below already represents it.
  -- career_power_score is the floored (earned-schedule) score the career
  -- rankings use; power_score is the fallback for rows written before the two
  -- were split.
  FOR v_season_rec IN
    SELECT COALESCE(career_power_score, power_score) AS season_score,
           match_wins,
           match_losses
    FROM public.team_season_stats
    WHERE team_id = p_team_id
      AND COALESCE(career_power_score, power_score) IS NOT NULL
      AND (v_current_season_id IS NULL OR season_id != v_current_season_id)
  LOOP
    DECLARE
      v_season_matches int;
    BEGIN
      v_season_matches := COALESCE(v_season_rec.match_wins, 0) + COALESCE(v_season_rec.match_losses, 0);
      IF v_season_matches > 0 THEN
        -- team_season_stats holds a 0-1 scale; multiply by 100.
        v_total_weighted_score := v_total_weighted_score + (v_season_rec.season_score * 100 * v_season_matches);
        v_total_matches := v_total_matches + v_season_matches;
      END IF;
    END;
  END LOOP;

  -- Current season, already on a 0-100 scale.
  SELECT COALESCE(career_power_score, power_score) AS season_score, wins, losses
  INTO v_current_rec
  FROM public.v_team_details
  WHERE team_id = p_team_id;

  IF v_current_rec IS NOT NULL AND v_current_rec.season_score IS NOT NULL THEN
    DECLARE
      v_current_matches int;
    BEGIN
      v_current_matches := COALESCE(v_current_rec.wins, 0) + COALESCE(v_current_rec.losses, 0);
      IF v_current_matches > 0 THEN
        v_total_weighted_score := v_total_weighted_score + (v_current_rec.season_score * v_current_matches);
        v_total_matches := v_total_matches + v_current_matches;
      END IF;
    END;
  END IF;

  IF v_total_matches > 0 THEN
    v_base_career_score := v_total_weighted_score / v_total_matches;
  ELSE
    -- A team that has played nothing scores 0, not a mid-table 50. Must match
    -- calculateCareerPowerScore.ts; the parity test asserts both sides.
    v_base_career_score := 0;
  END IF;

  -- Championship bonus, scaled by the SQUARED live weight of the division the
  -- title was won in, so a soft-field title cannot out-earn a hard schedule. A
  -- title in an unrated division (no weight) adds 0. The title still counts as a
  -- title on screen; it just earns no bonus points here.
  FOR v_champ_rec IN
    SELECT division_name FROM public.team_season_stats
    WHERE team_id = p_team_id AND champion = true
  LOOP
    v_div_weight := public.resolve_division_bonus_weight(v_champ_rec.division_name);
    IF v_div_weight IS NOT NULL THEN
      v_championship_bonus := v_championship_bonus + (7 * v_div_weight * v_div_weight);
    END IF;
  END LOOP;

  -- Runner-up bonus, same squared scaling. An unrated division adds 0.
  FOR v_champ_rec IN
    SELECT division_name FROM public.team_season_stats
    WHERE team_id = p_team_id AND runner_up = true
  LOOP
    v_div_weight := public.resolve_division_bonus_weight(v_champ_rec.division_name);
    IF v_div_weight IS NOT NULL THEN
      v_runner_up_bonus := v_runner_up_bonus + (4 * v_div_weight * v_div_weight);
    END IF;
  END LOOP;

  -- Career playoff record.
  SELECT
    COALESCE(SUM(CASE WHEN pm.winner_id = p_team_id THEN 1 ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN pm.loser_id = p_team_id THEN 1 ELSE 0 END), 0)
  INTO v_career_playoff_wins, v_career_playoff_losses
  FROM public.playoff_matches pm
  WHERE (pm.team1_id = p_team_id OR pm.team2_id = p_team_id)
    AND pm.winner_id IS NOT NULL
    AND pm.team1_id IS NOT NULL AND pm.team2_id IS NOT NULL;

  -- Competitive playoff wins. 0.89 matches calculatePlayoffStats.ts. This block
  -- needs no change for the unrated-division rule: a bracket whose division has
  -- no weight (NULL >= 0.89 is not true) is not counted, the same as the app,
  -- where a missing bracket weight reads as 0.85 and is not competitive.
  SELECT COALESCE(COUNT(*), 0) INTO v_competitive_playoff_wins
  FROM public.playoff_matches pm
  JOIN public.brackets b ON b.id = pm.bracket_id
  JOIN public.divisions d ON d.id = b.division_id
  WHERE pm.winner_id = p_team_id
    AND d.division_weight >= 0.89
    AND pm.team1_id IS NOT NULL AND pm.team2_id IS NOT NULL;

  -- Playoff performance bonus, rated by the RATED divisions the playoff runs
  -- actually happened in. AVG() skips the NULL an unrated season resolves to, so
  -- it averages over rated seasons only (sum and count). With no rated season it
  -- falls back to the team's current division weight. If that is unrated too, the
  -- win-rate bonus is 0. The win rate itself still counts every playoff match.
  SELECT AVG(public.resolve_division_bonus_weight(division_name))
  INTO v_playoff_weight
  FROM public.team_season_stats
  WHERE team_id = p_team_id AND playoff_rank IS NOT NULL;

  IF v_playoff_weight IS NULL THEN
    v_playoff_weight := v_team_division_weight;
  END IF;

  v_total_playoff_matches := v_career_playoff_wins + v_career_playoff_losses;
  IF v_total_playoff_matches > 0 AND v_playoff_weight IS NOT NULL THEN
    v_playoff_win_rate := v_career_playoff_wins::numeric / v_total_playoff_matches;
    v_playoff_bonus := GREATEST(0, (v_playoff_win_rate - 0.5) * 4 * v_playoff_weight);
  END IF;

  v_competitive_playoff_bonus := v_competitive_playoff_wins * 0.5;

  -- The cap is scaled by the strongest RATED division the team earned bonuses in
  -- (MAX() skips the NULL an unrated division resolves to), so a pile of
  -- soft-division titles cannot reach the ceiling a Competitive record can. With
  -- no rated bonus division it stays tied to the team's current division. If that
  -- is unrated too, the cap is 0: the whole bonus is 0.
  SELECT MAX(public.resolve_division_bonus_weight(division_name))
  INTO v_max_bonus_weight
  FROM public.team_season_stats
  WHERE team_id = p_team_id
    AND (champion = true OR runner_up = true OR playoff_rank IS NOT NULL);

  IF v_max_bonus_weight IS NULL THEN
    v_max_bonus_weight := v_team_division_weight;
  END IF;

  -- COALESCE is required. Without a weight the cap would be NULL, and LEAST()
  -- skips a NULL argument, so the bonus would be left uncapped.
  v_bonus_cap := 15 * COALESCE(v_max_bonus_weight, 0) * COALESCE(v_max_bonus_weight, 0);

  v_total_playoff_bonus := LEAST(v_bonus_cap,
    v_championship_bonus + v_runner_up_bonus + v_playoff_bonus + v_competitive_playoff_bonus
  );

  -- COALESCE is required here too. LEAST() skips a NULL argument, so
  -- LEAST(100, base + NULL) is 100: a NULL bonus would give a perfect score and
  -- a King Slayer badge. Nothing above can produce a NULL bonus now, so this is
  -- the safety net for the next edit.
  RETURN LEAST(100, v_base_career_score + COALESCE(v_total_playoff_bonus, 0));
END;
$function$;

COMMENT ON FUNCTION public.calculate_career_power_score(uuid) IS
  'Career power score for badge checks. Must stay identical to src/services/career/calculateCareerPowerScore.ts; supabase/tests/career_power_score_parity.sql shares fixtures with its unit test. A division with no known weight is unrated: it adds nothing to the bonus. A playoff bye (a winner and one empty team slot) is not counted.';

-- Re-stated from 20261117120000: CREATE OR REPLACE keeps grants, but a fresh
-- replay of the migrations must end in the same state. No GRANT is added: only
-- the database itself calls this function.
REVOKE EXECUTE ON FUNCTION public.calculate_career_power_score(uuid) FROM PUBLIC, anon, authenticated;
