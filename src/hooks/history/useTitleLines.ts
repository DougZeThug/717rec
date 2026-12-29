import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchChampionCardSources } from '@/services/seasonCard/fetchChampionCardSources';
import type { RecordBookSource } from '@/utils/history/recordBook';
import { readTitleLine, type TitleLine } from '@/utils/seasonCard/titleLine';

/** As long as the record book, which names the champions. */
const STALE_TIME = 30 * 60 * 1000;

const NONE: readonly never[] = [];

/**
 * How each champion of one season won its title, by team id. Undefined while it
 * is read, and an empty list after a failed read: the page then says what it
 * knows from the record book alone.
 */
export const useTitleLines = (
  seasonId: string | undefined,
  championIds: readonly string[],
  teams: RecordBookSource['teams'] | undefined,
  /** Older titles that the record book denies: no line counts one of them. */
  doubted: readonly { teamId: string; seasonId: string }[] = NONE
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
      Object.entries(data).map(([id, source]) => {
        const isDoubted = (seasonId: string) =>
          doubted.some((title) => title.teamId === id && title.seasonId === seasonId);
        // This read has one season's matches only, so it cannot see an older doubt.
        const seasons = source.seasons.map((season) =>
          isDoubted(season.id) ? { ...season, isTitleInDoubt: true } : season
        );
        return [id, readTitleLine({ ...source, seasons }, id, today)];
      })
    );
  }, [data, teams, doubted, isError, fetchStatus]);
};
