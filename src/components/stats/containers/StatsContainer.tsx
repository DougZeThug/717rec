import { lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SectionError } from '@/components/ui/SectionError';
import { useStandingsSortParam } from '@/hooks/stats/useStandingsSortParam';
import { useTeamsQuery } from '@/hooks/teams';
import { useCareerRankings } from '@/hooks/useCareerRankings';
import { useIsMobile } from '@/hooks/useMobile';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { useActiveSeason } from '@/hooks/useSeasons';
import { useTeamMembership } from '@/hooks/useTeamMembership';
import { useTeamRankings } from '@/hooks/useTeamRankings';
import { Match } from '@/types';
import { hasNoGamesYet, teamsHaveNoGames } from '@/utils/standings/noGamesYet';

import { CareerChartPlaceholder } from '../career/CareerChartHeader';
import CareerRankingsSection from '../career/CareerRankingsSection';
import { type StreakPending, StreakPendingContext } from '../streakPending';
import FullRankingsSection from './FullRankingsSection';
import LoadingStateContainer from './LoadingStateContainer';
import MoreStatsHeading from './MoreStatsHeading';
import StatsChartsSection from './StatsChartsSection';
import StatsPageHeader from './StatsPageHeader';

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
  // `true`: poll once a minute on league night, so standings follow the scores.
  const {
    data: teams,
    isLoading: isLoadingTeams,
    error: teamsError,
    dataUpdatedAt: teamsUpdatedAt,
    isFetching: teamsFetching,
  } = useTeamsQuery(undefined, true);
  const { rankings, refetch } = useTeamRankings(teams, matches);
  const { membership } = useTeamMembership();
  const [sort] = useStandingsSortParam();
  // Start the season fetch with the teams, not after them. The off-season line
  // and its history link wait for it; started late, it arrived after the page
  // had drawn and pushed the cards below it down.
  const { data: activeSeason } = useActiveSeason();

  // Off-season (every team 0-0 with no Power Score), the career rankings are
  // the first rows a reader sees, and their read is the longest on the page.
  // Start it as soon as the page knows: when the small seasons read finds no
  // active season (`null`, not `undefined` while it loads), or when the teams
  // say no team has played. Not after the page has drawn and the career
  // section has mounted. CareerRankingsSection uses the same table query, so
  // this is one read, not two.
  useCareerRankings({
    tableOnly: true,
    enabled: activeSeason === null || teamsHaveNoGames(teams),
  });

  // Only pass myTeamId if user has approved membership
  const myTeamId = membership?.is_approved ? membership.team_id : null;

  const noGamesYet = rankings.length > 0 && hasNoGamesYet(rankings);

  // The rows need only the teams read: rank, order, tie-breaks, divisions,
  // Power Score, W-L and badges all come from it (useTeamRankings, whose own
  // isLoading is this teams query or the matches). The matches feed only the
  // desktop Streak column, so the page waits for them only when the table is
  // sorted by streak; otherwise the Streak cells hold a placeholder until they
  // arrive. `matchesUpdatedAt` is 0 until the matches first arrive (TanStack's
  // `dataUpdatedAt`).
  const hasMatches = matchesUpdatedAt > 0;
  // The placeholder pulses while the matches load and stands still once their
  // read failed with nothing loaded. A retry clears the error (TanStack does
  // while there is no data), so it pulses again.
  const whyNoMatches: StreakPending = matchesError ? 'failed' : 'loading';
  const streakPending: StreakPending = hasMatches ? false : whyNoMatches;
  const isLoading = isLoadingTeams || (sort.field === 'streak' && isLoadingMatches);
  const hasError = teamsError || matchesError;
  // The teams have landed at least once. A failed matches read alone leaves
  // the table on screen, with the refresh-failed line in the header.
  const hasData = teams !== undefined;

  // The rows are as fresh as the teams. Once the matches have arrived too, the
  // standings are only as fresh as the older of the two.
  const updatedAt =
    teamsUpdatedAt && hasMatches ? Math.min(teamsUpdatedAt, matchesUpdatedAt) : teamsUpdatedAt;

  // Offline on a first visit the reads pause: no error and not loading, so the
  // page used to say "No teams have been added yet". The online flag decides
  // that, never the wording of an error.
  const isOnline = useOnlineStatus();
  const [retrying, setRetrying] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isMobile = useIsMobile();
  const scrollBehavior = useScrollBehavior();
  const moreStatsRef = useRef<HTMLHeadingElement>(null);
  const focusHeadingOnData = useRef(false);

  // The failure box only when there is nothing to show: no teams. A refetch
  // that fails after a good load keeps its data and sets the error beside it:
  // the teams poll every minute on league night, so one dropped poll used to
  // swap the whole table for an error. Now the table stays and the "Updated"
  // line in the header says the refresh failed. A failed matches read costs
  // only the streaks, so it never takes the table away. During a retry the
  // reads start again (no error, loading), so `retrying` keeps the box and its
  // focused button.
  const showFailure = !hasData && (Boolean(teamsError) || !isOnline || retrying);

  const handleRetry = useCallback(() => {
    focusHeadingOnData.current = true;
    setRetrying(true);
    // The teams and the matches, both. Settles when both are back.
    const stopRetrying = () => setRetrying(false);
    refetch().then(stopRetrying, stopRetrying);
  }, [refetch]);

  // The box (and the focused Try again in it) goes when the data arrives. Put
  // focus on the page title, so a keyboard or screen reader user is not left
  // on <body>. Only when focus was dropped: someone who moved on keeps it.
  useEffect(() => {
    if (!hasData || !focusHeadingOnData.current) return;
    focusHeadingOnData.current = false;
    const active = document.activeElement;
    if (!active || active === document.body) headingRef.current?.focus();
  }, [hasData]);

  const showMoreStats = () => {
    moreStatsRef.current?.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
    moreStatsRef.current?.focus({ preventScroll: true });
  };
  const rowsShown = !showFailure && !isLoading && rankings.length > 0 && !noGamesYet;

  let content: ReactNode;
  if (showFailure) {
    content = (
      <SectionError
        title="Standings"
        headline="Standings couldn’t load."
        // One reason at most. Offline is the one the page can be sure of.
        message={isOnline ? null : 'You’re offline. Standings load when the signal returns.'}
        onRetry={handleRetry}
        retrying={retrying}
        className="mb-4"
      />
    );
  } else if (isLoading) {
    content = <LoadingStateContainer />;
  } else {
    content = (
      <div className="font-inter">
        {rankings.length > 0 ? (
          <>
            <StreakPendingContext.Provider value={streakPending}>
              <FullRankingsSection rankings={rankings} myTeamId={myTeamId} />
            </StreakPendingContext.Provider>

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

            {/* Off-season, career totals are the live content: open them. */}
            <CareerRankingsSection defaultOpen={noGamesYet} />
          </>
        ) : (
          <NoTeamsAvailable />
        )}
      </div>
    );
  }

  return (
    // paper-clear: on the paper page the wash goes, so the paper shows. A faint
    // wash (bg-muted) separates this container from a white page. A dark page
    // needs no separation, so it stays transparent there.
    //
    // The header (and its h1) is drawn in every state, so the page names itself
    // while it loads and when it fails, and there is one header, not two.
    <div className="paper-clear max-w-7xl mx-auto px-2 sm:px-4 bg-muted dark:bg-transparent">
      <StatsPageHeader
        headingRef={headingRef}
        updatedAt={updatedAt}
        isRefreshing={teamsFetching || matchesFetching}
        onRefresh={refetch}
        refreshFailed={Boolean(hasError)}
        loading={isLoading && !showFailure}
        onShowMore={isMobile && rowsShown ? showMoreStats : undefined}
      />
      {content}
    </div>
  );
};

export default StatsContainer;
