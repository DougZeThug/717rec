import type { Team } from '@/types';
import type { LeagueSeasonResult, TeamSeasonResult } from '@/types/teamAdvancedStats';
import { formatOrdinal } from '@/utils/percentileUtils';

/**
 * Whether a team has a result this season: a match won or lost, or a current
 * Power Score (v_team_details gives none before the first completed match).
 * Without one, the team page and the Teams page show last season instead.
 */
export const hasCurrentResults = (team: Pick<Team, 'power_score' | 'wins' | 'losses'>): boolean =>
  (team.power_score ?? null) !== null || (team.wins ?? 0) + (team.losses ?? 0) > 0;

/** A season whose only matches were ties: no match won or lost. */
export const isTiesOnly = (season: TeamSeasonResult): boolean =>
  season.matchWins + season.matchLosses === 0;

/**
 * The team's most recent season with a result: the newest row (the list comes
 * newest first, by season start date) with a match won or lost, a stored Power
 * Score, or a game played. The SQL stores no Power Score for a season without
 * a match won or lost, so a season of ties only is found by its game counts. A
 * tie stored with no game counts is still skipped, as is a season row with no
 * result at all, such as a season that has just begun. Null for a team with none.
 */
export const pickLastSeason = <T extends TeamSeasonResult>(seasons: readonly T[]): T | null =>
  seasons.find(
    (season) =>
      season.matchWins + season.matchLosses > 0 ||
      season.powerScore !== null ||
      season.gameWins + season.gameLosses > 0
  ) ?? null;

/**
 * The one order for "last season", on the Teams page and the team page alike:
 * newest start date first (an unknown date last), and the season id breaks a
 * tie, so two seasons that start the same day always come in the same order.
 */
export const newestSeasonFirst = (
  a: { seasonId: string; seasonStartDate: string | null },
  b: { seasonId: string; seasonStartDate: string | null }
): number =>
  (b.seasonStartDate ?? '').localeCompare(a.seasonStartDate ?? '') ||
  a.seasonId.localeCompare(b.seasonId);

/**
 * Each team's last season (pickLastSeason) from the league-wide read, which is
 * not in date order. A team with no season result has no entry.
 */
export const lastSeasonByTeam = (
  rows: readonly LeagueSeasonResult[]
): Map<string, LeagueSeasonResult> => {
  const byTeam = new Map<string, LeagueSeasonResult[]>();
  for (const row of rows) {
    const teamRows = byTeam.get(row.teamId);
    if (teamRows) teamRows.push(row);
    else byTeam.set(row.teamId, [row]);
  }

  const last = new Map<string, LeagueSeasonResult>();
  for (const [teamId, teamRows] of byTeam) {
    const season = pickLastSeason(teamRows.sort(newestSeasonFirst));
    if (season) last.set(teamId, season);
  }
  return last;
};

/**
 * The playoff finish stored for a season, in words, or null. Only what is
 * stored: champion and runner-up flags, then the playoff place. There is no
 * stored regular-season standing, so none is made up.
 */
export const lastSeasonFinish = (
  season: Pick<TeamSeasonResult, 'isChampion' | 'isRunnerUp' | 'playoffRank'>
): string | null => {
  if (season.isChampion) return 'Champion';
  if (season.isRunnerUp) return 'Runner-up';
  if (season.playoffRank === null) return null;
  if (season.playoffRank === 1) return 'Champion';
  if (season.playoffRank === 2) return 'Runner-up';
  if (season.playoffRank === 3) return 'Third place';
  return `${formatOrdinal(season.playoffRank)} in the playoffs`;
};
