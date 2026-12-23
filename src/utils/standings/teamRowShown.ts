import type { Ranking } from '@/types';

import { hasNoGamesYet } from './noGamesYet';

/**
 * Whether a team has a row on screen in the standings. A division with no
 * games yet is one ruled line with no rows, so its teams have none.
 */
export const teamRowShown = (
  rankings: readonly Ranking[],
  teamId: string | null | undefined,
  showUnified: boolean
): boolean => {
  const team = teamId ? rankings.find((row) => row.teamId === teamId) : undefined;
  if (!team) return false;
  const group = showUnified
    ? rankings
    : rankings.filter((row) => (row.divisionName || '') === (team.divisionName || ''));
  return !hasNoGamesYet(group);
};
