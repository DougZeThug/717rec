import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchChampionCardSources } from '@/services/seasonCard/fetchChampionCardSources';
import type { RecordBookSource } from '@/utils/history/recordBook';
import { readTitleLine, type TitleLine } from '@/utils/seasonCard/titleLine';

/** As long as the record book, which names the champions. */
const STALE_TIME = 30 * 60 * 1000;

/**
 * How each champion of one season won its title, by team id. Undefined while it
 * is read, and an empty list after a failed read: the page then says what it
 * knows from the record book alone.
 */
export const useTitleLines = (
  seasonId: string | undefined,
  championIds: readonly string[],
  teams: RecordBookSource['teams'] | undefined
): Record<string, TitleLine> | undefined => {
  const { data, isError, fetchStatus } = useQuery({
    // Under the root of the record book: a saved score marks both stale.
    queryKey: ['record-book', 'title-lines', seasonId, championIds],
    queryFn: () => fetchChampionCardSources(seasonId ?? '', championIds),
    enabled: Boolean(seasonId) && championIds.length > 0,
    staleTime: STALE_TIME,
  });
  return useMemo(() => {
    if (!data || !teams) return isError || fetchStatus === 'paused' ? {} : undefined;
    const today = teams.map(({ id, name, logoUrl }) => ({
      id,
      name,
      logoUrl: logoUrl ?? null,
      // Only links ask for this, and a line has none.
      isListed: false,
    }));
    return Object.fromEntries(
      Object.entries(data).map(([id, source]) => [id, readTitleLine(source, id, today)])
    );
  }, [data, teams, isError, fetchStatus]);
};
