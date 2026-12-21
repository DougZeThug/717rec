import type { Ranking, Team } from '@/types';

/*
 * Before the first game of a season every team reads 0-0 with no Power Score,
 * so a standings table is rows of zeros. These checks let a page say
 * "No games yet" instead. They only read the numbers: nothing is filtered,
 * ranked or scored differently.
 *
 * A team with a played match always has a Power Score (it is NULL only for a
 * team with no matches), so a tie with no game wins still counts as played.
 */

type RankingGames = Pick<Ranking, 'wins' | 'losses' | 'gamesWon' | 'gamesLost' | 'powerScore'>;

/** One standings row whose team has not played: no match, no game, no Power Score. */
export const rankingHasNoGames = (row: RankingGames): boolean =>
  row.wins + row.losses + row.gamesWon + row.gamesLost === 0 && row.powerScore == null;

/** True when no team in these standings rows has played a game yet. */
export const hasNoGamesYet = (rows: readonly RankingGames[]): boolean =>
  rows.every(rankingHasNoGames);

type TeamGames = Pick<Team, 'wins' | 'losses' | 'game_wins' | 'game_losses' | 'power_score'>;

/** The same check for a team from the teams list (season totals, snake_case fields). */
export const teamHasNoGames = (team: TeamGames): boolean =>
  (team.wins ?? 0) + (team.losses ?? 0) + (team.game_wins ?? 0) + (team.game_losses ?? 0) === 0 &&
  team.power_score == null;

/** Off-season by the teams list alone: there are teams, and none has played yet. */
export const teamsHaveNoGames = (teams: readonly TeamGames[] | undefined): boolean =>
  teams !== undefined && teams.length > 0 && teams.every(teamHasNoGames);
