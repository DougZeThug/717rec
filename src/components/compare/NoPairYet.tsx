import React, { lazy, Suspense } from 'react';
import { Link } from 'react-router';

import { useHasRecordBook } from '@/hooks/history/useHasRecordBook';
import { useSeasonPhase } from '@/hooks/scheduling/useSeasonPhase';
import type { Team } from '@/types';
import { RIVALRIES_HREF } from '@/utils/historyLinks';

const Line: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div className="space-y-2 text-center">
    <p className="text-muted-foreground">Pick two teams to see how they match up.</p>
    {children}
  </div>
);

// From the edition's own chunk: a reader who comes from Insights has it already.
// When it does not download, the dropdowns still work and the line stands alone.
const ClosestRivalry = lazy(() =>
  import('@/components/insights/offseason/OffseasonEdition').then(
    (module) => ({ default: module.ClosestRivalry }),
    () => ({ default: () => <Line /> })
  )
);

/** Between seasons only: with a season running, Insights has no rivalries. */
const RivalriesLink: React.FC = () =>
  useSeasonPhase().phase === 'between' && (
    <Link
      to={RIVALRIES_HREF}
      className="hit-area-44 inline-block text-sm underline underline-offset-2"
    >
      The closest rivalries, on Insights
    </Link>
  );

/**
 * Compare with no team chosen: the closest rivalry, as Insights prints it, when
 * this visit has already read the league's results (Insights or the Record Book).
 * This page never asks for them itself: that read is about 0.8 MB.
 */
export const NoPairYet: React.FC<{ teams: Team[] }> = ({ teams }) => {
  const hasRecordBook = useHasRecordBook();
  if (!hasRecordBook) {
    return (
      <Line>
        <RivalriesLink />
      </Line>
    );
  }
  return (
    <Suspense fallback={<Line />}>
      <ClosestRivalry teams={teams}>
        <Line />
      </ClosestRivalry>
    </Suspense>
  );
};
