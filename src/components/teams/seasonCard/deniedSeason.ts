import { createContext, useContext } from 'react';

import { placementOf } from '@/components/badges/sealFacts';
import type { TeamBadgeEvent } from '@/types/badges';
import type { PlayoffFinish } from '@/utils/career/types';

/**
 * The season whose stored place the season card (or its headline) on this page does not take over,
 * because the bracket denies it: a final was corrected after the season closed.
 * The rest of the page must not tell that title again lower down, so it holds
 * the place back too ("Place under review"). Every other season stays as stored.
 * Null when neither has been read, and on every page that has no provider.
 */
export const DeniedSeasonContext = createContext<string | null>(null);

export const useDeniedSeason = (): string | null => useContext(DeniedSeasonContext);

interface StoredPlace {
  seasonId: string;
  playoffRank: number | null;
  isChampion: boolean;
  isRunnerUp: boolean;
  isTop3: boolean;
}

/** One season's row, without its place when that is the season in question. */
export const withoutDeniedPlace = <T extends StoredPlace>(row: T, denied: string | null): T =>
  row.seasonId === denied
    ? {
        ...row,
        playoffRank: null,
        isChampion: false,
        isRunnerUp: false,
        isTop3: false,
        ...('isPlaceUnderReview' in row && { isPlaceUnderReview: true }),
      }
    : row;

/** The same for the playoff history, with the titles and second places that count. */
export const withoutDeniedFinish = (
  totals: {
    championships: number;
    runner_ups: number;
    playoff_finishes?: PlayoffFinish[];
  },
  denied: string | null
) => {
  const finishes = totals.playoff_finishes ?? [];
  // A finish with no season on record is never the one in question.
  const isHeld = (finish: PlayoffFinish) => denied !== null && finish.season_id === denied;
  const held = finishes.filter(isHeld);
  return {
    championships: totals.championships - held.filter((finish) => finish.champion).length,
    runnerUps: totals.runner_ups - held.filter((finish) => finish.runner_up).length,
    finishes: finishes.map((finish) =>
      isHeld(finish) ? { ...finish, rank: null, champion: false, runner_up: false } : finish
    ),
  };
};

/** The seals, without the one for the place in that season. Other badges stay. */
export const withoutDeniedSeal = (
  badges: TeamBadgeEvent[],
  denied: string | null
): TeamBadgeEvent[] =>
  denied === null
    ? badges
    : badges.filter((badge) => badge.season_id !== denied || !placementOf(badge.badge_type));
