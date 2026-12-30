import { useMemo } from 'react';

import { useRecordBookSource } from '@/hooks/history/useRecordBookSource';
import { useCareerRankings } from '@/hooks/useCareerRankings';
import { correctRankings } from '@/utils/career/careerCheck';

/**
 * The career table's rows (Hidden teams too), with every figure that the league's results
 * deny counted again or under review. The table's own read has no archived results, so it
 * shows first and stays fast. The results come after it, from the read that the Record
 * Book, History and Insights share. Until they arrive, or when they do not load, the
 * stored figures stand, as on the Teams page.
 */
export const useCheckedCareerTable = (enabled: boolean) => {
  const table = useCareerRankings({ includeHidden: true, enabled, tableOnly: true });
  const { data: source } = useRecordBookSource(enabled && Boolean(table.data));
  const data = useMemo(
    () => (table.data && source ? correctRankings(table.data, source) : table.data),
    [table.data, source]
  );
  return { ...table, data };
};
