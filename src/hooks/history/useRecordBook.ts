import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useCareerRankings } from '@/hooks/useCareerRankings';
import { fetchRecordBookSource } from '@/services/history/RecordBookService';
import { buildRecordBook, type RecordBook } from '@/utils/history/recordBook';

/** Past results change only when an admin edits history; a long cache is safe. */
const STALE_TIME = 30 * 60 * 1000;

interface RecordBookState {
  book: RecordBook | null;
  isLoading: boolean;
  isError: boolean;
  /** The career rankings (Most career wins) are still loading. */
  careerLoading: boolean;
  /** The career rankings failed; the other three records still show. */
  careerError: boolean;
  refetch: () => void;
}

/**
 * The League Record Book. Reads nothing until `enabled` (the reader opened
 * it). The book's own reads share one cached key; Most career wins reuses the
 * Standings career table's read (tableOnly, Hidden teams included), so it
 * shows the same numbers and costs nothing if already loaded. That read skips
 * the archived matches the book has already read; it gives career W-L the same
 * as the full read (careerTablePath.integration.test.tsx).
 */
export const useRecordBook = (enabled: boolean): RecordBookState => {
  const source = useQuery({
    // One cache key. A literal root, so the query-root guard sees it; a score
    // save marks it stale (MATCH_RELATED_QUERY_ROOTS), as it does the career rankings.
    queryKey: ['record-book'],
    queryFn: fetchRecordBookSource,
    enabled,
    staleTime: STALE_TIME,
  });
  const career = useCareerRankings({ includeHidden: true, enabled, tableOnly: true });

  const book = useMemo(() => {
    if (!source.data) return null;
    const careers = career.data?.map((ranking) => ({
      teamId: ranking.teamId,
      wins: ranking.careerMatchWins,
      losses: ranking.careerMatchLosses,
    }));
    return buildRecordBook(source.data, careers);
  }, [source.data, career.data]);

  return {
    book,
    isLoading: enabled && source.isLoading,
    // Only when nothing loaded: a failed refresh keeps the book on screen.
    isError: source.isError && !source.data,
    careerLoading: enabled && career.isLoading,
    careerError: career.isError && !career.data,
    refetch: () => {
      source.refetch().catch(() => undefined);
      career.refetch().catch(() => undefined);
    },
  };
};
