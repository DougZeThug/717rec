import { useQuery } from '@tanstack/react-query';

import { fetchRecordBookSource } from '@/services/history/RecordBookService';

/** Past results change only when an admin edits history; a long cache is safe. */
const STALE_TIME = 30 * 60 * 1000;

/**
 * The league's stored results, for the Record Book (History) and the offseason
 * edition (Insights). Both pages share this one cached read.
 */
export const useRecordBookSource = (enabled: boolean) =>
  useQuery({
    // One cache key. A literal root, so the query-root guard sees it; a score
    // save marks it stale (MATCH_RELATED_QUERY_ROOTS), as it does the career rankings.
    queryKey: ['record-book'],
    queryFn: fetchRecordBookSource,
    enabled,
    staleTime: STALE_TIME,
  });
