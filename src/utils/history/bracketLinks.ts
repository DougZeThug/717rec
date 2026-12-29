/** One playoff bracket a team played in. */
export interface TeamPlayoffBracket {
  bracketId: string;
  seasonId: string;
  /** False for a legacy bracket: the Playoffs page cannot draw it. */
  drawable: boolean;
}

/** The Playoffs page with that season picked and that bracket open. */
export const playoffBracketHref = (seasonId: string, bracketId: string, teamId?: string): string =>
  `/playoffs?season=${encodeURIComponent(seasonId)}&bracket=${encodeURIComponent(bracketId)}${teamId ? `&team=${encodeURIComponent(teamId)}` : ''}`;

/**
 * The link to the bracket a team played in that season, or null. Only when
 * the answer is certain: the team played in exactly one bracket that season
 * and it can be drawn (a legacy bracket cannot). No guess by division name.
 */
export const findTeamSeasonBracketHref = (
  brackets: readonly TeamPlayoffBracket[] | undefined,
  seasonId: string | null | undefined
): string | null => {
  if (!brackets || !seasonId) return null;
  const inSeason = brackets.filter((bracket) => bracket.seasonId === seasonId);
  if (inSeason.length !== 1 || !inSeason[0].drawable) return null;
  return playoffBracketHref(seasonId, inSeason[0].bracketId);
};

/** A stale team parameter must not highlight a path in a different draw. */
export const linkedBracketTeam = (params: URLSearchParams, openBracketId: string | null) => {
  if (!openBracketId || params.get('bracket') !== openBracketId) return undefined;
  return params.get('team') || undefined;
};
