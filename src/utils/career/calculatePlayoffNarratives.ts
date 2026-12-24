import { formatPlayoffPlace } from './playoffPlace';
import type { SeasonStats } from './types';

export interface PlayoffConsistency {
  seasonsPlayed: number;
  seasonsInPlayoffs: number;
  playoffRate: number;
}

/**
 * Calculates how consistently a team makes the playoffs across seasons.
 * A team "made playoffs" if it has a stored place for that season OR it played a
 * playoff match in it: a stored place can be missing.
 */
export const calculatePlayoffConsistency = (
  seasonStats: SeasonStats[] | null,
  seasonsWithPlayoffMatches: { has: (seasonId: string) => boolean } = new Set<string>()
): PlayoffConsistency => {
  if (!seasonStats || seasonStats.length === 0) {
    return { seasonsPlayed: 0, seasonsInPlayoffs: 0, playoffRate: 0 };
  }

  const seasonsPlayed = seasonStats.length;
  const seasonsInPlayoffs = seasonStats.filter(
    (s) =>
      s.playoff_rank != null || (s.season_id != null && seasonsWithPlayoffMatches.has(s.season_id))
  ).length;
  const playoffRate = seasonsPlayed > 0 ? (seasonsInPlayoffs / seasonsPlayed) * 100 : 0;

  return { seasonsPlayed, seasonsInPlayoffs, playoffRate };
};

/**
 * Gets notable playoff finishes for narrative display.
 * Returns the best finishes with labels.
 */
export const getPlayoffFinishLabel = (rank: number, isTied = false): string => {
  if (rank === 1) return 'Champion';
  if (rank === 2) return 'Runner-up';
  if (rank === 3) return 'Third Place';
  return formatPlayoffPlace(rank, isTied);
};
