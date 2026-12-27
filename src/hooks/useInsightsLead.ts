import { useMemo } from 'react';

import { useRecordBookSource } from '@/hooks/history/useRecordBookSource';
import { usePublishedRecapEdition } from '@/hooks/useRecapEditions';
import { pickStakesSplit, type StakesSplit } from '@/utils/history/stakesSplit';

interface InsightsLead {
  split: StakesSplit | null;
  /** True during the first try only: a failed read must not hold the page. */
  isLoading: boolean;
}

/**
 * The lead story of Insights while a season runs. Two reads, both shared with
 * other pages: the Record Book's and the published recap's. With either one
 * missing the page still works; with no Record Book it has no lead.
 */
export const useInsightsLead = (activeTeamIds: string[]): InsightsLead => {
  const book = useRecordBookSource(true);
  const recap = usePublishedRecapEdition();

  const split = useMemo(() => {
    if (!book.data) return null;
    const active = book.data.seasons.find((season) => season.isActive || season.playoffsActive);
    // Last season's headline says nothing about this one.
    const isCurrent = active !== undefined && recap.data?.facts.seasonId === active.id;
    const headline = isCurrent ? recap.data?.version.headline : null;
    return pickStakesSplit(book.data, new Set(activeTeamIds), headline);
  }, [book.data, recap.data, activeTeamIds]);

  return {
    split,
    // errorUpdateCount too: a read that failed starts again from zero failures
    // when the reader comes back to the tab, and must not take the page away.
    isLoading: [book, recap].some(
      (read) => read.isLoading && read.failureCount === 0 && read.errorUpdateCount === 0
    ),
  };
};
