import { useActiveSeason, usePlayoffActiveSeason } from '@/hooks/useSeasons';
import { leagueTodayKey } from '@/utils/leagueNight';
import { upcomingSeasonStart } from '@/utils/nextSeason';
import type { SeasonPhase } from '@/utils/schedule/nightOutlook';

interface SeasonPhaseResult {
  /** `unknown` while it loads, and when a read failed or waits for the network. */
  phase: SeasonPhase;
  /** The active season's first day, 'yyyy-MM-dd'. It can still be ahead. */
  activeStart: string | null;
  /** The first day of the season to come, when one is known. */
  nextStart: string | null;
  /** A read is really in flight. False after an error, and offline. */
  isLoading: boolean;
}

/**
 * Where the league is now. Starting the playoffs makes the season inactive, so
 * "no active season" alone does not mean that nothing is played. The playoffs
 * read is sent only when no season runs yet. Neither read polls: an open page
 * sees a change after a reload, or on a return once the answer is ten minutes old.
 */
export const useSeasonPhase = (): SeasonPhaseResult => {
  const active = useActiveSeason();
  const activeStart = active.data?.start_date ?? null;
  const isRunning = activeStart !== null && activeStart <= leagueTodayKey();
  const playoffs = usePlayoffActiveSeason({ enabled: active.data !== undefined && !isRunning });

  if (isRunning) return { phase: 'season', activeStart, nextStart: null, isLoading: false };

  const nextStart = activeStart ?? upcomingSeasonStart();
  if (active.data === undefined || playoffs.data === undefined) {
    const isLoading = active.data === undefined ? active.isLoading : playoffs.isLoading;
    return { phase: 'unknown', activeStart, nextStart, isLoading };
  }
  return {
    phase: playoffs.data ? 'playoffs' : 'between',
    activeStart,
    nextStart,
    isLoading: false,
  };
};
