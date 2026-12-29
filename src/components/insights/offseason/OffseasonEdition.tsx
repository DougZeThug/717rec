import React, { useMemo } from 'react';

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
const OffseasonEdition: React.FC<{ phase: SeasonPhase; nextStart: string | null }> = ({
  phase,
  nextStart,
}) => {
  const { data, isLoading, refetch } = useRecordBookSource(true);
  const stories = useMemo(() => data && buildOffseasonStories(data, leagueTodayKey()), [data]);
  const championIds = useMemo(
    () => (stories?.champions?.champions ?? []).map(({ teamId }) => teamId),
    [stories]
  );
  const titleLines = useTitleLines(stories?.champions?.seasonId, championIds, data?.teams);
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
