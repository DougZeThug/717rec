import { createContext, useContext } from 'react';

import { placementOf } from '@/components/badges/sealFacts';
import { useTeamBadges } from '@/hooks/useTeamBadges';
import type { TeamBadgeEvent } from '@/types/badges';
import type { PlayoffFinish } from '@/utils/career/types';

/**
 * The seasons whose stored place the team's bracket denies: a final was corrected after
 * the season closed. The season card and its headline do not take that place over, and no
 * other part of the page may tell it, so each holds it back too ("Place under review").
 * Every other season stays as stored. Empty while neither card nor headline has read the
 * results, and on every page that has no provider.
 */
export const DeniedSeasonsContext = createContext<ReadonlySet<string>>(new Set());

export const useDeniedSeasons = (): ReadonlySet<string> => useContext(DeniedSeasonsContext);

interface StoredPlace {
  seasonId: string;
  playoffRank: number | null;
  isChampion: boolean;
  isRunnerUp: boolean;
  isTop3: boolean;
}

/** One season's row, without its place when the bracket denies it. */
export const withoutDeniedPlace = <T extends StoredPlace>(
  row: T,
  denied: ReadonlySet<string>
): T =>
  denied.has(row.seasonId)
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
  denied: ReadonlySet<string>
) => {
  const finishes = totals.playoff_finishes ?? [];
  // A finish with no season on record is never the one in question.
  const isHeld = (finish: PlayoffFinish) => denied.has(finish.season_id ?? '');
  const held = finishes.filter(isHeld);
  return {
    championships: totals.championships - held.filter((finish) => finish.champion).length,
    runnerUps: totals.runner_ups - held.filter((finish) => finish.runner_up).length,
    finishes: finishes.map((finish) =>
      isHeld(finish) ? { ...finish, rank: null, champion: false, runner_up: false } : finish
    ),
  };
};

/** The seals, without the ones for those places. Other badges stay. */
export const withoutDeniedSeals = (
  badges: TeamBadgeEvent[],
  denied: ReadonlySet<string>
): TeamBadgeEvent[] =>
  badges.filter((badge) => !denied.has(badge.season_id ?? '') || !placementOf(badge.badge_type));

/** The team's seals and badges as this page may show them. Undefined until they are read. */
export const useShownSeals = (teamId: string): TeamBadgeEvent[] | undefined => {
  const denied = useDeniedSeasons();
  const { data: badges } = useTeamBadges(teamId);
  return badges && withoutDeniedSeals(badges, denied);
};
