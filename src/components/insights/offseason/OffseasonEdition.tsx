import React, { useMemo } from 'react';

import { useScrollToLinkedSeason } from '@/components/history/useScrollToLinkedSeason';
import PageHeader from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/loading-state';
import { useRecordBookSource } from '@/hooks/history/useRecordBookSource';
import { useTitleLines } from '@/hooks/history/useTitleLines';
import { buildOffseasonStories } from '@/utils/history/offseasonStories';
import { leagueTodayKey } from '@/utils/leagueNight';
import type { SeasonPhase } from '@/utils/schedule/nightOutlook';

import EditionMasthead from './EditionMasthead';
import EditionStories from './EditionStories';

// Compare loads it from here, so the two pages share one chunk.
export { ClosestRivalry } from './ClosestRivalry';

/** The page with nothing to print: a title and one printed note. */
const Note: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="max-w-2xl mx-auto px-4 py-6">
    <PageHeader title={title} />
    <div className="paper-note text-center py-16 px-4">{children}</div>
  </div>
);

/**
 * The Insights page when there are no live numbers: stories from the finished
 * seasons. Loaded lazily, so a page with live numbers does not carry it.
 */
const OffseasonEdition: React.FC<{
  phase: SeasonPhase;
  nextStart: string | null;
  /** The reader has moved on the page already: a link to the rivalries does not pull them. */
  hasReaderMoved?: boolean;
}> = ({ phase, nextStart, hasReaderMoved = false }) => {
  const { data, isLoading, refetch } = useRecordBookSource(true);
  const fromBook = useMemo(() => data && buildOffseasonStories(data, leagueTodayKey()), [data]);
  const lastSeasonId = fromBook?.champions?.seasonId;
  const championIds = useMemo(
    () => (fromBook?.champions?.champions ?? []).map(({ teamId }) => teamId),
    [fromBook]
  );
  const titleLines = useTitleLines(lastSeasonId, championIds, data?.teams, fromBook?.doubted);
  // The lines come from a read of their own, which can be newer than the book: a
  // title they deny leaves every story, not only its own line.
  const stories = useMemo(() => {
    const denied = championIds.filter((teamId) => titleLines?.[teamId]?.kind === 'doubt');
    if (!data || !lastSeasonId || denied.length === 0) return fromBook;
    return buildOffseasonStories(
      data,
      leagueTodayKey(),
      denied.map((teamId) => ({ teamId, seasonId: lastSeasonId }))
    );
  }, [data, fromBook, lastSeasonId, championIds, titleLines]);
  useScrollToLinkedSeason(Boolean(stories?.rivalries) && !hasReaderMoved);
  const title = phase === 'between' ? 'The Offseason' : 'League Insights';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] py-8">
        <h1 className="sr-only">{title}</h1>
        <LoadingState message="Opening the league history..." size="lg" />
      </div>
    );
  }

  // Failed, or offline before the first read. A failed refresh keeps its data.
  if (!data) {
    return (
      <Note title={title}>
        <p role="alert">The league history did not load.</p>
        <Button variant="outline" className="mt-4 min-h-11" onClick={() => refetch()}>
          Try again
        </Button>
      </Note>
    );
  }

  if (!stories) {
    return (
      <Note title="League Insights">
        <h2 className="text-xl font-semibold text-foreground mb-2">No data yet</h2>
        <p className="text-muted-foreground">
          League insights will appear once teams have played some matches.
        </p>
      </Note>
    );
  }

  return (
    <article>
      <EditionMasthead phase={phase} nextStart={nextStart} seasonName={stories.seasonName} />
      <EditionStories stories={stories} titleLines={titleLines} />
    </article>
  );
};

export default OffseasonEdition;
