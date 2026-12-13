import { Lightbulb } from 'lucide-react';
import React, { lazy, Suspense } from 'react';

import PageHeader from '@/components/layout/PageHeader';
import { SectionHeader } from '@/components/ui/CollapsibleSection';
import { ErrorDisplay } from '@/components/ui/error-display';
import { LoadingState } from '@/components/ui/loading-state';
import { Skeleton } from '@/components/ui/skeleton';
import WinterSection from '@/components/winter/WinterSection';
import {
  type DivisionStrength,
  type ParityMetrics,
  useLeagueInsights,
} from '@/hooks/useLeagueInsights';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

import DivisionMatchupsCard from './DivisionMatchupsCard';
import LeagueOverviewCards from './LeagueOverviewCards';
import LeagueParityCard from './LeagueParityCard';
import TopPerformersSection from './TopPerformersSection';

const DivisionStrengthChart = lazy(() => import('./DivisionStrengthChart'));

/**
 * Every branch names the page. Until the numbers arrive the spinner was the
 * whole page, with no heading for a screen reader to land on.
 */
const LOADING_HEADING = <h1 className="sr-only">League Insights</h1>;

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

/** Loads league insights and lays out overview cards, charts, matchups, and top performers. */
const LeagueInsightsContainer: React.FC = () => {
  const { overview, divisionStrength, parity, topPerformers, isLoading, error, refetch } =
    useLeagueInsights();
  const { isWinterTheme } = useSeasonalTheme();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] py-8">
        {LOADING_HEADING}
        <LoadingState message="Crunching the numbers..." size="lg" />
      </div>
    );
  }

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

  if (!overview) {
    return (
      // A visible page title and side margins, like the other pages' empty
      // states. `paper-note`: the printed-note empty state on paper
      // (src/styles/paper.css).
      <div className="max-w-2xl mx-auto px-4 py-6">
        <PageHeader title="League Insights" />
        <div className="paper-note text-center py-16 px-4">
          <Lightbulb
            className="paper-note-glyph mx-auto size-12 text-muted-foreground/50 mb-4"
            aria-hidden="true"
          />
          <h2 className="text-xl font-semibold text-foreground mb-2">No Data Yet</h2>
          <p className="text-muted-foreground">
            League insights will appear once teams have played some matches.
          </p>
        </div>
      </div>
    );
  }

  return (
    <WinterSection
      showIcicles
      lightIcicles
      className={cn(
        'max-w-7xl mx-auto px-2 sm:px-4',
        // Winter clears the section wash. On the paper the cards sit straight
        // on the page, with no grey box behind them.
        isWinterTheme && 'bg-transparent'
      )}
    >
      {/* paper-page-title: the poster page title on paper (paper.css); the
          bulb is hidden there (paper-hide), as on the other paper pages. */}
      <SectionHeader
        title="League Insights"
        headingLevel="h1"
        icon={Lightbulb}
        iconColor="text-amber-500 paper-hide"
        className="paper-page-title paper-fit"
      />

      <div className="space-y-6">
        {/* Overview stat cards */}
        <LeagueOverviewCards overview={overview} />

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
      </div>
    </WinterSection>
  );
};

export default LeagueInsightsContainer;
