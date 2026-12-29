import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useSyncExternalStore } from 'react';

import type { SeasonCardSource } from '@/types/seasonCard';
import { deniedSeasonOf } from '@/utils/seasonCard/trustBracket';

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

/**
 * The season whose stored place the card on this page does not take over, or
 * null. It reads the rows that the card itself has loaded (`useSyncExternalStore`),
 * so it asks the server for nothing, and a page with no card loads no card code.
 */
export const useDeniedSeasonOfCard = (
  teamId: string | undefined,
  season: string | null
): string | null => {
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const subscribe = useCallback((onChange: () => void) => cache.subscribe(onChange), [cache]);
  const readRows = () =>
    teamId && season
      ? (client.getQueryData<SeasonCardSource>(seasonCardKey(teamId, season)) ??
        readLastCard(client, teamId, season)?.data)
      : undefined;
  const rows = useSyncExternalStore(subscribe, readRows, () => undefined);
  return useMemo(() => (rows ? deniedSeasonOf(rows) : null), [rows]);
};
