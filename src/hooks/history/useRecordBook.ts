import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useCareerRankings } from '@/hooks/useCareerRankings';
import { fetchRecordBookSource } from '@/services/history/RecordBookService';
import { buildRecordBook, type RecordBook } from '@/utils/history/recordBook';

/** Past results change only when an admin edits history; a long cache is safe. */
const STALE_TIME = 30 * 60 * 1000;

/** The one cache key of the Record Book's own reads. */
const RECORD_BOOK_QUERY_KEY = ['history', 'record-book'] as const;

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
 * career rankings with Hidden teams included (the Standings career table's
 * cache), so it shows the same numbers and costs nothing if already loaded.
 */
export const useRecordBook = (enabled: boolean): RecordBookState => {
  const source = useQuery({
    queryKey: RECORD_BOOK_QUERY_KEY,
    queryFn: fetchRecordBookSource,
    enabled,
    staleTime: STALE_TIME,
  });
  const career = useCareerRankings({ includeHidden: true, enabled });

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
      void source.refetch();
      void career.refetch();
    },
  };
};
