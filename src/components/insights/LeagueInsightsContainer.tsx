import React, { lazy, Suspense } from 'react';

import { PAGE_FRAME } from '@/components/layout/pageFrame';
import { SectionHeader } from '@/components/ui/CollapsibleSection';
import { ErrorDisplay } from '@/components/ui/error-display';
import { LoadingState } from '@/components/ui/loading-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useSeasonPhase } from '@/hooks/scheduling/useSeasonPhase';
import { useHasReaderMoved } from '@/hooks/useHasReaderMoved';
import { useInsightsLead } from '@/hooks/useInsightsLead';
import {
  type DivisionStrength,
  type ParityMetrics,
  useLeagueInsights,
} from '@/hooks/useLeagueInsights';
import type { SeasonPhase } from '@/utils/schedule/nightOutlook';

import DivisionMatchupsCard from './DivisionMatchupsCard';
import LeagueOverviewCards from './LeagueOverviewCards';
import LeagueParityCard from './LeagueParityCard';
import StakesSplitLead from './StakesSplitLead';
import TopPerformersSection from './TopPerformersSection';

const DivisionStrengthChart = lazy(() => import('./DivisionStrengthChart'));
const OffseasonEdition = lazy(() => import('./offseason/OffseasonEdition'));

/**
 * Every branch names the page. Until the numbers arrive the spinner was the
 * whole page, with no heading for a screen reader to land on.
 */
const LOADING_HEADING = <h1 className="sr-only">League Insights</h1>;

const LOADING = (
  <div className="flex items-center justify-center min-h-[40vh] py-8">
    {LOADING_HEADING}
    <LoadingState message="Crunching the numbers..." size="lg" />
  </div>
);

/** Division strength chart beside the parity card. */
const ChartsRow: React.FC<{
  divisionStrength: DivisionStrength[];
  parity: ParityMetrics | null;
  totalTeams: number;
}> = ({ divisionStrength, parity, totalTeams }) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
    <Suspense fallback={<Skeleton className="h-[320px] w-full rounded-lg" />}>
      <DivisionStrengthChart divisions={divisionStrength} />
    </Suspense>
    {parity && <LeagueParityCard parity={parity} totalTeams={totalTeams} />}
  </div>
);

interface PhaseProps {
  phase: SeasonPhase;
  nextStart: string | null;
  hasReaderMoved: boolean;
}

/** The finished seasons' stories, in a chunk of their own. */
const Edition: React.FC<PhaseProps> = (props) => (
  <Suspense fallback={LOADING}>
    <OffseasonEdition {...props} />
  </Suspense>
);

/** One checked story first, when there is one; then the charts, the records and the totals. */
const LiveInsights: React.FC<PhaseProps> = (props) => {
  const {
    overview,
    divisionStrength,
    parity,
    topPerformers,
    activeTeamIds,
    isLoading,
    error,
    refetch,
  } = useLeagueInsights();
  const lead = useInsightsLead(activeTeamIds);

  // The lead sits on top, so the page waits for it: arriving later, it would
  // push the chart someone is reading. It waits for one try, never for a retry.
  if (isLoading || (lead.isLoading && !error)) return LOADING;

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        {LOADING_HEADING}
        <ErrorDisplay
          variant="card"
          error="We could not load league insights. Please try again."
          onRetry={refetch}
        />
      </div>
    );
  }

  // No result yet this season, or in these playoffs: the last seasons' stories.
  if (!overview) return <Edition {...props} />;

  return (
    // On the paper the cards sit straight on the page, with no grey box behind them.
    <div className={PAGE_FRAME}>
      {/* paper-page-title: the poster page title on paper (paper.css). */}
      <SectionHeader
        title="League Insights"
        headingLevel="h1"
        className="paper-page-title paper-fit"
      />

      <div className="space-y-6">
        {lead.split && <StakesSplitLead split={lead.split} />}

        {/* Charts row */}
        <ChartsRow
          divisionStrength={divisionStrength}
          parity={parity}
          totalTeams={overview.totalTeams}
        />

        {/* Division-vs-division aggregate records */}
        <DivisionMatchupsCard />

        {/* Top performers */}
        <TopPerformersSection performers={topPerformers} />

        {/* The league's totals: true, but no story, so they come last. */}
        <LeagueOverviewCards overview={overview} />
      </div>
    </div>
  );
};

/** Live numbers while a season runs; between seasons, the offseason edition and no live read. */
const LeagueInsightsContainer: React.FC = () => {
  const { phase, nextStart, isLoading } = useSeasonPhase();
  const hasReaderMoved = useHasReaderMoved();
  if (phase === 'unknown' && isLoading) return LOADING;
  const props = { phase, nextStart, hasReaderMoved };
  return phase === 'between' ? <Edition {...props} /> : <LiveInsights {...props} />;
};

export default LeagueInsightsContainer;
