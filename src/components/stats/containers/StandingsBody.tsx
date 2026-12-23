import { lazy, type Ref, Suspense } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Ranking } from '@/types';

import { CareerChartPlaceholder } from '../career/CareerChartHeader';
import CareerRankingsSection from '../career/CareerRankingsSection';
import { InsightsLink } from '../InsightsLink';
import { type StreakPending, StreakPendingContext } from '../streakPending';
import FullRankingsSection from './FullRankingsSection';
import MoreStatsHeading from './MoreStatsHeading';
import StatsChartsSection from './StatsChartsSection';

// Lazy load the chart component to defer loading recharts bundle
const AllTeamsCareerPowerScoreChart = lazy(() =>
  import('../career/AllTeamsCareerPowerScoreChart').then((module) => ({
    default: module.AllTeamsCareerPowerScoreChart,
  }))
);

const NoTeamsAvailable = () => (
  <Card className="paper-panel bg-card text-card-foreground border border-border rounded-xl shadow-xs font-inter">
    <CardHeader>
      <CardTitle as="h2" className="paper-title font-bold">
        No teams available
      </CardTitle>
      <CardDescription>There are no teams to show right now.</CardDescription>
    </CardHeader>
    <CardContent>
      <p className="text-muted-foreground font-inter">No teams have been added yet.</p>
    </CardContent>
  </Card>
);

interface StandingsBodyProps {
  rankings: Ranking[];
  myTeamId: string | null;
  streakPending: StreakPending;
  /** Every team is 0-0: no leaderboard, no charts, and the career totals open. */
  noGamesYet: boolean;
  isMobile: boolean;
  /** The phone's "More stats" heading, for the link in the page header to go to. */
  moreStatsRef: Ref<HTMLHeadingElement>;
}

/** Everything under the page header once the teams are in: the rows first, then the extra stats. */
const StandingsBody = ({
  rankings,
  myTeamId,
  streakPending,
  noGamesYet,
  isMobile,
  moreStatsRef,
}: StandingsBodyProps) => (
  <div className="font-inter">
    {rankings.length > 0 ? (
      <>
        <StreakPendingContext.Provider value={streakPending}>
          <FullRankingsSection rankings={rankings} myTeamId={myTeamId} />
        </StreakPendingContext.Provider>

        {/* Off-season, career totals are the live content: open, and first. */}
        {noGamesYet && <CareerRankingsSection defaultOpen />}

        {/* Phone: the rows come first, so the top three and Insights are here. */}
        {isMobile && (
          <MoreStatsHeading rankings={noGamesYet ? [] : rankings} headingRef={moreStatsRef} />
        )}

        {/* Before the first game the charts have nothing to draw. */}
        {!noGamesYet && <StatsChartsSection rankings={rankings} />}

        {/* The closed card's own size, so nothing below moves when it arrives. */}
        <Suspense fallback={<CareerChartPlaceholder />}>
          <AllTeamsCareerPowerScoreChart />
        </Suspense>

        {!noGamesYet && <CareerRankingsSection defaultOpen={false} />}
      </>
    ) : (
      <>
        <NoTeamsAvailable />
        {/* A phone's header does not have this link, and there is no "More stats". */}
        {isMobile && <InsightsLink className="mt-4" />}
      </>
    )}
  </div>
);

export default StandingsBody;
