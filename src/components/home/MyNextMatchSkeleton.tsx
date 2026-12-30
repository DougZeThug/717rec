import React from 'react';

import { Skeleton } from '@/components/ui/skeleton';

import { BoardNote } from './BoardLine';

// One fixture row: [time stub | logo and name | action], 64px tall like MatchRow.
export const FixtureRowSkeleton: React.FC = () => (
  <div className="flex min-h-16 items-stretch border-t border-paper-ink md:even:border-l dark:border-paper-cream/60">
    <div className="flex w-[68px] shrink-0 flex-col items-center justify-center gap-1.5 border-r border-dashed border-paper-ink dark:border-paper-cream/60">
      <Skeleton className="h-6 w-11" />
      <Skeleton className="h-2.5 w-5" />
    </div>
    <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5">
      <Skeleton className="size-10 shrink-0 md:size-12" />
      <div className="flex min-w-0 flex-col gap-1.5">
        <Skeleton className="h-2.5 w-4" />
        <Skeleton className="h-5 w-32" />
      </div>
    </div>
  </div>
);

// The same frame as the loaded card (PaperSection with "Your matches"): a heavy
// rule, a label row, two fixture rows and the board line, so the swap does not jump.
const MyNextMatchSkeleton: React.FC = () => {
  return (
    <section className="paper-section -mx-3 border-t-2 border-paper-ink sm:-mx-7 md:mx-0 dark:border-paper-cream">
      <div className="flex min-h-11 items-center justify-between gap-3 px-3">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-3 w-20" />
      </div>
      <div className="flex flex-col">
        <div className="grid grid-cols-1 md:grid-cols-2">
          <FixtureRowSkeleton />
          <FixtureRowSkeleton />
        </div>
        <BoardNote placeholder />
      </div>
    </section>
  );
};

export default MyNextMatchSkeleton;
