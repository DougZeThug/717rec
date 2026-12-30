import { notifyManager, type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useSyncExternalStore } from 'react';

import type { SeasonCardSource } from '@/types/seasonCard';
import {
  type CorrectedSeason,
  correctedSeason,
  deniedSeasonsOf,
} from '@/utils/seasonCard/trustBracket';

/**
 * Where a season card's stored rows are kept: under the root of the team's
 * stored seasons, so a saved score marks them stale.
 */
export const seasonCardKey = (teamId: string, season: string) => [
  'team-season-results',
  teamId,
  'card',
  season,
];

/** The 'last' card, when it is about this season: the same rows, already read. */
export const readLastCard = (client: QueryClient, teamId: string, season: string) => {
  const last = client.getQueryState<SeasonCardSource>(seasonCardKey(teamId, 'last'));
  return last?.data?.season?.id === season ? last : undefined;
};

const NONE_DENIED: ReadonlySet<string> = new Set();

interface CardChecks {
  /** The seasons whose stored place the team's own results deny. */
  deniedSeasons: ReadonlySet<string>;
  /** What the results say of a season whose stored record they deny, or null. */
  correctionOf: (seasonId: string) => CorrectedSeason | null;
}

/**
 * What the season card on this page knows of the team's stored records. It reads the rows that the card itself has loaded (`useSyncExternalStore`),
 * so it asks the server for nothing, and a page with no card loads no card code.
 */
export const useChecksOfCard = (teamId: string | undefined, season: string | null): CardChecks => {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const subscribe = useCallback(
    // On the next tick: a card can start its read while React draws it, and this page may not
    // change in the middle of that.
    (onChange: () => void) => cache.subscribe(notifyManager.batchCalls(onChange)),
    [cache]
  );
  const readRows = () =>
    teamId && season
      ? (client.getQueryData<SeasonCardSource>(seasonCardKey(teamId, season)) ??
        readLastCard(client, teamId, season)?.data)
      : undefined;
  const rows = useSyncExternalStore(subscribe, readRows, () => undefined);
  return useMemo(
    () => ({
      deniedSeasons: rows ? deniedSeasonsOf(rows) : NONE_DENIED,
      correctionOf: (seasonId) => (rows ? correctedSeason(rows, seasonId) : null),
    }),
    [rows]
  );
};
