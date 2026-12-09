import React, { lazy, Suspense } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import WinterSection from '@/components/winter/WinterSection';
import { useTeamsQuery } from '@/hooks/teams';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { useTeamMembership } from '@/hooks/useTeamMembership';
import { useTeamRankings } from '@/hooks/useTeamRankings';
import { cn } from '@/lib/utils';
import { Match } from '@/types';

import CareerRankingsSection from '../career/CareerRankingsSection';
import StatsErrorState from '../StatsErrorState';
import FullRankingsSection from './FullRankingsSection';
import LoadingStateContainer from './LoadingStateContainer';
import StatsChartsSection from './StatsChartsSection';
import StatsPageHeader from './StatsPageHeader';

// Lazy load the chart component to defer loading recharts bundle
const AllTeamsCareerPowerScoreChart = lazy(() =>
  import('../career/AllTeamsCareerPowerScoreChart').then((module) => ({
    default: module.AllTeamsCareerPowerScoreChart,
  }))
);

/**
 * The page has to name itself before its data arrives. Until the rankings load,
 * the skeleton was the whole page and a screen reader landing here was told
 * nothing about where it was.
 */
const LOADING_HEADING = <h1 className="sr-only">Standings</h1>;

const NoTeamsAvailable = () => (
  <Card className="paper-panel bg-card text-card-foreground border border-border rounded-xl shadow-xs font-inter">
    <CardHeader>
      <CardTitle className="paper-title font-bold">No Teams Available</CardTitle>
      <CardDescription>There are no teams to show right now.</CardDescription>
    </CardHeader>
    <CardContent>
      <p className="text-muted-foreground font-inter">No teams have been added yet.</p>
    </CardContent>
  </Card>
);

interface StatsContainerProps {
  matches: Match[];
  isLoadingMatches: boolean;
  matchesError: Error | null;
  /** When the matches last arrived (ms), and whether they are being fetched. */
  matchesUpdatedAt?: number;
  matchesFetching?: boolean;
}

const StatsContainer = ({
  matches,
  isLoadingMatches,
  matchesError,
  matchesUpdatedAt = 0,
  matchesFetching = false,
}: StatsContainerProps) => {
  const { isWinterTheme } = useSeasonalTheme();
  // `true`: poll once a minute on league night, so standings follow the scores.
  const {
    data: teams,
    isLoading: isLoadingTeams,
    error: teamsError,
    dataUpdatedAt: teamsUpdatedAt,
    isFetching: teamsFetching,
  } = useTeamsQuery(undefined, true);
  const { rankings, isLoading: isLoadingRankings, refetch } = useTeamRankings(teams, matches);
  const { membership } = useTeamMembership();

  // Only pass myTeamId if user has approved membership
  const myTeamId = membership?.is_approved ? membership.team_id : null;

  const isLoading = isLoadingTeams || isLoadingMatches || isLoadingRankings;
  const hasError = teamsError || matchesError;

  // Standings need both the teams and the matches, so they are only as fresh as
  // the older of the two.
  const updatedAt =
    teamsUpdatedAt && matchesUpdatedAt ? Math.min(teamsUpdatedAt, matchesUpdatedAt) : 0;

  if (hasError) {
    return (
      <>
        {LOADING_HEADING}
        <StatsErrorState teamsError={teamsError} matchesError={matchesError} onRetry={refetch} />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        {LOADING_HEADING}
        <LoadingStateContainer />
      </>
    );
  }

  return (
    <WinterSection
      showIcicles
      lightIcicles
      className={cn(
        // paper-clear: on the paper page the wash goes, so the paper shows.
        'paper-clear max-w-7xl mx-auto px-2 sm:px-4',
        // A faint wash separates this container from a white page. A dark page
        // needs no separation, so it stays transparent there.
        isWinterTheme ? 'bg-transparent' : 'bg-muted dark:bg-transparent'
      )}
    >
      <StatsPageHeader
        updatedAt={updatedAt}
        isRefreshing={teamsFetching || matchesFetching}
        onRefresh={refetch}
      />

      <div className="font-inter">
        {rankings.length > 0 ? (
          <>
            <FullRankingsSection rankings={rankings} myTeamId={myTeamId} />

            <StatsChartsSection rankings={rankings} />

            <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
              <AllTeamsCareerPowerScoreChart />
            </Suspense>

            <CareerRankingsSection />
          </>
        ) : (
          <NoTeamsAvailable />
        )}
      </div>
    </WinterSection>
  );
};

export default StatsContainer;
