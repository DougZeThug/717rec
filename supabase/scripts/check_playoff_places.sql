-- Teams with a bracket match whose stored playoff place differs from it. READ ONLY.
--
-- NOT A MIGRATION. See docs/OPERATIONS.md section 6m, step 6.
-- EXPECT 0 ROWS. Run it after a season is closed, or after a save in the History editor.
--
-- The rule: champion 1, runner-up 2, then the teams by the losers-bracket round they
-- went out in. Teams that went out in the same round share a place. A match counts when
-- it has a winner and a loser (a bye has no loser).
-- A stored place of a team with no bracket match is not listed: the oldest seasons have
-- places but no brackets.
-- Two places were judged by hand, because their old brackets have irregular match rows:
-- Shut Your Cornhole (Spring 2025) and Bag Assassins (Summer 2 2025).

WITH played AS (
  SELECT b.season_id, b.id AS bracket_id, b.title,
         coalesce(b.wb_champion_id, last_match.winner_id) AS champion_id,
         pm.match_type, pm.round, pm.winner_id, pm.loser_id
  FROM public.playoff_matches pm
  JOIN public.brackets b ON b.id = pm.bracket_id
  JOIN public.seasons s ON s.id = b.season_id AND s.is_archived
  -- The 2025 brackets before fall store no champion: take the winner of the last match.
  LEFT JOIN LATERAL (
    SELECT f.winner_id
    FROM public.playoff_matches f
    WHERE f.bracket_id = b.id AND f.match_type IN ('finals', 'winners')
      AND f.winner_id IS NOT NULL AND f.loser_id IS NOT NULL
    ORDER BY (f.match_type = 'finals') DESC, f.round DESC, f.position DESC
    LIMIT 1
  ) last_match ON true
  WHERE pm.winner_id IS NOT NULL AND pm.loser_id IS NOT NULL
),
runner_up AS (
  -- Who lost the last match to the champion: the final, or the last winners match in a
  -- bracket with no final on record.
  SELECT DISTINCT ON (bracket_id) bracket_id, loser_id AS team_id
  FROM played
  WHERE winner_id = champion_id AND match_type IN ('finals', 'winners')
  ORDER BY bracket_id, (match_type = 'finals') DESC, round DESC
),
entrants AS (
  SELECT p.season_id, p.bracket_id, p.title, p.champion_id, e.team_id,
         -- The same score as archive_season: a losers round beats every winners round.
         coalesce(
           max(p.round) FILTER (WHERE p.match_type = 'losers' AND p.loser_id = e.team_id) + 1000,
           max(p.round) FILTER (WHERE p.match_type = 'winners' AND p.loser_id = e.team_id),
           0
         ) AS out_score
  FROM played p
  CROSS JOIN LATERAL (VALUES (p.winner_id), (p.loser_id)) AS e(team_id)
  GROUP BY 1, 2, 3, 4, 5
),
others AS (
  SELECT e.bracket_id, e.team_id,
         -- With no losers bracket nobody is 3rd: archive_season starts these teams at 4.
         CASE WHEN max(e.out_score) OVER (PARTITION BY e.bracket_id) > 1000 THEN 2 ELSE 3 END
           + rank() OVER (PARTITION BY e.bracket_id ORDER BY e.out_score DESC) AS place
  FROM entrants e
  LEFT JOIN runner_up r ON r.bracket_id = e.bracket_id
  WHERE e.team_id IS DISTINCT FROM e.champion_id AND e.team_id IS DISTINCT FROM r.team_id
),
expected AS (
  SELECT e.season_id, e.title, e.team_id,
         CASE WHEN e.team_id = e.champion_id THEN 1
              WHEN e.team_id = r.team_id THEN 2
              ELSE o.place END AS place
  FROM entrants e
  LEFT JOIN runner_up r ON r.bracket_id = e.bracket_id
  LEFT JOIN others o ON o.bracket_id = e.bracket_id AND o.team_id = e.team_id
)
SELECT s.name AS season, x.title AS bracket, t.name AS team,
       tss.playoff_rank AS stored_place, x.place AS place_from_matches
FROM expected x
JOIN public.seasons s ON s.id = x.season_id
JOIN public.teams t ON t.id = x.team_id
LEFT JOIN public.team_season_stats tss ON tss.season_id = x.season_id AND tss.team_id = x.team_id
WHERE tss.playoff_rank IS DISTINCT FROM x.place
  AND (s.name, t.name) NOT IN (
    ('Spring 2025', 'Shut Your Cornhole'),
    ('Summer 2 2025', 'Bag Assassins')
  )
ORDER BY 1, 2, 5, 3;
