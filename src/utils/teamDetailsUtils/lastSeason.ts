import type { TeamSeasonResult } from '@/types/teamAdvancedStats';
import { formatOrdinal } from '@/utils/percentileUtils';

/**
 * The team's most recent season with a result: the newest row (the list comes
 * newest first, by season start date) with a match won or lost, or a
 * stored Power Score (a team with only ties has one). A season row with neither,
 * such as a season that has just begun, is skipped. Null for a team with none.
 */
export const pickLastSeason = (seasons: readonly TeamSeasonResult[]): TeamSeasonResult | null =>
  seasons.find(
    (season) => season.matchWins + season.matchLosses > 0 || season.powerScore !== null
  ) ?? null;

/**
 * The playoff finish stored for a season, in words, or null. Only what is
 * stored: champion and runner-up flags, then the playoff place. There is no
 * stored regular-season standing, so none is made up.
 */
export const lastSeasonFinish = (season: TeamSeasonResult): string | null => {
  if (season.isChampion) return 'Champion';
  if (season.isRunnerUp) return 'Runner-up';
  if (season.playoffRank === null) return null;
  if (season.playoffRank === 1) return 'Champion';
  if (season.playoffRank === 2) return 'Runner-up';
  if (season.playoffRank === 3) return 'Third place';
  return `${formatOrdinal(season.playoffRank)} in the playoffs`;
};
