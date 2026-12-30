import { ArrowLeft, BarChart3, GraduationCap, Swords, TrendingUp } from 'lucide-react';
import {
  type ComponentProps,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import TeamBadgeCollection from '@/components/badges/TeamBadgeCollection';
import { PAGE_FRAME } from '@/components/layout/pageFrame';
import PageBreadcrumbs from '@/components/navigation/PageBreadcrumbs';
import SeoHead from '@/components/seo/SeoHead';
import HeadToHeadRecords from '@/components/stats/HeadToHeadRecords';
import CareerReviewNote from '@/components/teams/CareerReviewNote';
import LastSeasonCards from '@/components/teams/LastSeasonCards';
import MatchList, { type TeamPast } from '@/components/teams/MatchList';
import NextMatchStrip from '@/components/teams/NextMatchStrip';
import PlayerList from '@/components/teams/PlayerList';
import RivalryHighlights from '@/components/teams/RivalryHighlights';
import {
  DeniedSeasonContext,
  useDeniedSeason,
  withoutDeniedSeal,
} from '@/components/teams/seasonCard/deniedSeason';
import { SubsectionHeading } from '@/components/teams/shared/SubsectionHeading';
import StatBreakdown from '@/components/teams/StatBreakdown';
import TeamAdvancedStatsSection from '@/components/teams/TeamAdvancedStatsSection';
import TeamDetailsStickyNav from '@/components/teams/TeamDetailsStickyNav';
import TeamHeader from '@/components/teams/TeamHeader';
import TeamPerformanceCards from '@/components/teams/TeamPerformanceCards';
import TeamPlayerStatsSection from '@/components/teams/TeamPlayerStatsSection';
import TeamTotals from '@/components/teams/TeamTotals';
import { Button } from '@/components/ui/button';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { ErrorDisplay } from '@/components/ui/error-display';
import { Skeleton } from '@/components/ui/skeleton';
import { type LiveCheck, useLiveProgressCheck } from '@/hooks/live-scoring/useLiveProgress';
import { useTeamsQuery } from '@/hooks/teams';
import { useChecksOfCard } from '@/hooks/teams/seasonCardCache';
import { useRecordFollowsResults } from '@/hooks/teams/useRecordFollowsResults';
import { useTeamSeasonResults } from '@/hooks/teams/useTeamSeasonResults';
import { useEntryState, useIsReturnVisit } from '@/hooks/useEntryState';
import { useOverdueClock } from '@/hooks/useOverdueClock';
import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { useResolveTeamSlug } from '@/hooks/useResolveTeamSlug';
import useScrollRestoration from '@/hooks/useScrollRestoration';
import { useTeamBadges } from '@/hooks/useTeamBadges';
import { useTeamDetails } from '@/hooks/useTeamDetails';
import { useTeamMatches } from '@/hooks/useTeamMatches';
import { useTeamRankings } from '@/hooks/useTeamRankings';
import { cn } from '@/lib/utils';
import type { Match } from '@/types';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { getUIErrorMessage, isNotFoundError } from '@/utils/errorHandler';
import { hasNightCome } from '@/utils/leagueNight';
import { teamLog } from '@/utils/logger';
import { isMatchOpenForScoring } from '@/utils/matchStatus';
import { isMatchOverdue } from '@/utils/myMatchNight';
import { hasCurrentResults, pickLastSeason } from '@/utils/teamDetailsUtils/lastSeason';
import { calculateClutchRecord } from '@/utils/teamDetailsUtils/matchOutcomeUtils';
import { calculateSweepRate } from '@/utils/teamDetailsUtils/sweepRateUtils';
import {
  buildTeamSeo,
  toPercent,
  toTeamCanonicalPath,
} from '@/utils/teamDetailsUtils/teamSeoUtils';
import { teamSectionsOpen } from '@/utils/teamSectionsOpen';
import { isUUID } from '@/utils/teamSlug';

// Recharts-backed components — lazy-loaded so the recharts vendor chunk
// only downloads when the user opens these collapsible sections.
const TeamReportCard = lazy(() => import('@/components/teams/TeamReportCard'));
const TeamCareerPowerScoreChart = lazy(
  () => import('@/components/teams/TeamCareerPowerScoreChart')
);
// Only on its own link (`?card=...`), which the headline below opens.
const TeamSeasonCard = lazy(() => import('@/components/teams/seasonCard/TeamSeasonCard'));
// The words of the season card. Its code loads only between seasons.
// It is an extra: when it does not download (weak signal, a new version), the page stays without it.
const LastSeasonStory = lazy(() =>
  import('@/components/teams/seasonCard/LastSeasonStory').catch(() => ({ default: () => null }))
);
const ChartFallback = () => <Skeleton className="h-48 w-full" />;

type TeamDetail = NonNullable<ReturnType<typeof useTeamDetails>['team']>;
type TeamRanking = NonNullable<ReturnType<typeof useTeamRankings>['rankings']>[number];
type SweepStats = ReturnType<typeof calculateSweepRate>;
type ClutchRecord = ReturnType<typeof calculateClutchRecord>;

// Derive this team's rank, ranking row, and the field size from the rankings list.
const getTeamRankInfo = (
  rankings: ReturnType<typeof useTeamRankings>['rankings'],
  teamId: string | undefined
): {
  teamRank: number | undefined;
  teamRanking: TeamRanking | undefined;
  totalTeams: number | undefined;
} => {
  const index = rankings?.findIndex((r) => r.teamId === teamId) ?? -1;
  return {
    teamRank: index >= 0 ? index + 1 : undefined,
    teamRanking: index >= 0 ? rankings?.[index] : undefined,
    totalTeams: rankings?.length,
  };
};

// Debug log of the current render's team data (no-op in production logger).
const logTeamRender = (team: TeamDetail | null | undefined) => {
  teamLog(
    'TeamDetails rendering with team data:',
    team
      ? {
          name: team.name,
          power_score: team.power_score,
          sos: team.sos,
          win_percentage: team.win_percentage || 0,
          game_win_percentage: team.game_win_percentage || 0,
        }
      : 'Loading team...'
  );
};

/**
 * What the empty Match History may say about a team with no match this season.
 * Undefined: it never played. No answer (a failed read, or one that waits for a
 * connection) is not "never played".
 */
const teamPast = (data: ReturnType<typeof useTeamSeasonResults>['data']): TeamPast | undefined => {
  if (!data) return { kind: 'unknown' };
  const last = pickLastSeason(data);
  return last
    ? { kind: 'played', seasonId: last.seasonId, seasonName: last.seasonName }
    : undefined;
};

/**
 * The next match still to be played. The list comes back oldest first, and
 * postponed or canceled matches drop out. An unscored match 16+ hours old is
 * owed a score, not "next", so it does not hide tonight's match. Nor does a
 * match that live scoring decided: it only waits for an admin. When the live
 * read gave no answer, the first open match is next only as a guess:
 * `failedCheck` says so and lets the reader try again.
 */
const useTeamNextMatch = (
  upcomingMatches: Match[]
): { nextMatch: Match | undefined; failedCheck: LiveCheck | null } => {
  // Moves on when a match turns overdue.
  const now = useOverdueClock(upcomingMatches);
  const toPlay = upcomingMatches.filter(
    (match) => isMatchOpenForScoring(match) && !isMatchOverdue(match, now)
  );
  const { liveProgress, failedCheck } = useLiveProgressCheck(
    toPlay.filter((match) => hasNightCome(match.date)).map((match) => match.id)
  );
  const nextMatch = toPlay.find(
    (match) => !(hasNightCome(match.date) && liveProgress.get(match.id)?.isDecided)
  );
  // A match on a night still to come cannot be over.
  return { nextMatch, failedCheck: hasNightCome(nextMatch?.date) ? failedCheck : null };
};

/**
 * Whether a section starts open. How the reader left it wins on Back and
 * Forward, also when they never touched it: the section bar changes the address
 * that opened it. A closed section would also move everything under it, and hold
 * no link to return focus to.
 */
const useSectionOpen = (section: string, teamId: string | undefined, defaultOpen = false) => {
  const [isOpen, onOpenChange] = useEntryState(`team-section:${section}:${teamId}`, defaultOpen);
  return { defaultOpen: isOpen, onOpenChange };
};

interface TeamStatsSectionProps {
  team: TeamDetail;
  teamId: string | undefined;
  winPct: number;
  gamePct: number;
  teamRank: number | undefined;
  totalTeams: number | undefined;
  teamRanking: TeamRanking | undefined;
  sweepStats: SweepStats;
  clutchRecord: ClutchRecord;
  /** The team played before, or its past seasons could not be read. */
  hasPastSeasons: boolean;
  defaultOpen?: boolean;
}

const TeamStatsSection = ({
  team,
  teamId,
  winPct,
  gamePct,
  teamRank,
  totalTeams,
  teamRanking,
  sweepStats,
  clutchRecord,
  hasPastSeasons,
  defaultOpen,
}: TeamStatsSectionProps) => (
  <section id="stats" className="scroll-mt-20" aria-labelledby="stats-heading">
    <CollapsibleSection
      title="Stats & Report Card"
      icon={BarChart3}
      iconColor="text-blue-500"
      {...useSectionOpen('stats', teamId, defaultOpen)}
      headingId="stats-heading"
      // No game this season: no "0-0" in the closed header.
      summaryValue={hasCurrentResults(team) ? `${team.wins}-${team.losses}` : undefined}
    >
      {/* No result this season: the blocks would be zeros and a false rank. */}
      {hasCurrentResults(team) && (
        <StatBreakdown
          wins={team.wins ?? 0}
          losses={team.losses ?? 0}
          winPercentage={winPct.toFixed(1)}
          gamesWon={team.game_wins || 0}
          gamesLost={team.game_losses || 0}
          gameWinPercentage={gamePct.toFixed(1)}
          strengthOfSchedule={team.sos?.toFixed(3) || '0.000'}
          closeMatchLosses={team.close_match_losses || 0}
          powerScore={team.power_score || 0}
          rank={teamRank}
          totalTeams={totalTeams}
          rankChange={teamRanking?.rankChange}
          sweeps={sweepStats.sweeps}
          sweepRate={sweepStats.sweepRate}
          clutchWins={clutchRecord.clutchWins}
          clutchWinPct={clutchRecord.clutchWinPct}
          clutchGame3s={clutchRecord.game3Matches}
        />
      )}
      {teamId && (
        <div className={hasCurrentResults(team) ? 'mt-4 pt-4 border-t border-border' : undefined}>
          <TeamAdvancedStatsSection teamId={teamId} />
        </div>
      )}
      {teamId && (
        <div className="mt-4 pt-4 border-t border-border">
          <SubsectionHeading icon={GraduationCap}>Report Card</SubsectionHeading>
          <Suspense fallback={<ChartFallback />}>
            <TeamReportCard
              teamId={teamId}
              standalone
              initialMode={hasCurrentResults(team) ? 'season' : 'career'}
              hasPastSeasons={hasPastSeasons}
            />
          </Suspense>
        </div>
      )}
    </CollapsibleSection>
  </section>
);

interface TeamMatchupsSectionProps {
  teamId: string | undefined;
  teamName: string;
  defaultOpen?: boolean;
}

const TeamMatchupsSection = ({ teamId, teamName, defaultOpen }: TeamMatchupsSectionProps) => (
  <section id="h2h" className="scroll-mt-20" aria-labelledby="h2h-heading">
    <CollapsibleSection
      title="Matchups & Rivalries"
      icon={Swords}
      iconColor="text-rose-500"
      {...useSectionOpen('h2h', teamId, defaultOpen)}
      headingId="h2h-heading"
    >
      {teamId && <RivalryHighlights teamId={teamId} standalone />}
      {teamId && (
        <div className="mt-4">
          <HeadToHeadRecords teamId={teamId} teamName={teamName} standalone />
        </div>
      )}
    </CollapsibleSection>
  </section>
);

const TeamMatchHistorySection = ({
  teamId = '',
  defaultOpen,
  ...listProps
}: Pick<ComponentProps<typeof MatchList>, 'matches' | 'isLoading' | 'hasError' | 'past'> & {
  teamId: string | undefined;
  defaultOpen: boolean;
}) => (
  <section id="matches" className="scroll-mt-20" aria-labelledby="matches-heading">
    <MatchList
      title="Match History"
      teamId={teamId}
      isPast
      highlightWinnerLoser
      collapsible
      headingId="matches-heading"
      {...listProps}
      {...useSectionOpen('matches', teamId, defaultOpen)}
    />
  </section>
);

/** Every seal and badge the team has, but none for a place the bracket denies. */
const TrophyCase = ({ teamId }: { teamId: string }) => {
  const deniedSeason = useDeniedSeason();
  // The collection reads the badges itself. An empty id asks for nothing.
  const { data: badges } = useTeamBadges(deniedSeason ? teamId : '');
  return (
    <TeamBadgeCollection
      teamId={teamId}
      prefetchedBadges={
        deniedSeason && badges ? withoutDeniedSeal(badges, deniedSeason) : undefined
      }
      size="lg"
      // 0 = no limit: the trophy case shows every title the team won.
      maxDisplay={0}
      orientation="horizontal"
      className="gap-3"
      showEmptyState
    />
  );
};

const TeamCareerSection = ({
  teamId,
  defaultOpen,
}: {
  teamId: string | undefined;
  defaultOpen?: boolean;
}) => (
  <section id="career" className="scroll-mt-20" aria-labelledby="career-heading">
    <CollapsibleSection
      title="Career & Achievements"
      icon={TrendingUp}
      {...useSectionOpen('career', teamId, defaultOpen)}
      headingId="career-heading"
    >
      {teamId && <CareerReviewNote teamId={teamId} />}
      {teamId && <TeamTotals teamId={teamId} standalone />}
      {teamId && (
        <div className="mt-4">
          <Suspense fallback={<ChartFallback />}>
            <TeamCareerPowerScoreChart teamId={teamId} standalone />
          </Suspense>
        </div>
      )}
      {teamId && (
        <div className="mt-4 pt-4 border-t border-border">
          <h3 className="paper-caps font-inter uppercase text-xs tracking-widest text-muted-foreground mb-3">
            Achievements
          </h3>
          <TrophyCase teamId={teamId} />
        </div>
      )}
    </CollapsibleSection>
  </section>
);

/** The season a link asks a card for: 'last', a season id, or null for no card. */
const readCardSeason = (value: string | null): string | null =>
  value === 'last' || isUUID(value ?? '') ? value : null;

/** Sections a link may name, matching the ids on the page. */
const LINKABLE_SECTIONS = ['performance', 'stats', 'h2h', 'matches', 'career'];

const MobileBackButton = ({ onBack }: { onBack: () => void }) => (
  <div className="flex items-center md:hidden">
    <Button
      variant="ghost"
      size="sm"
      className="min-h-11 px-3"
      onClick={onBack}
      aria-label="Go back to previous page"
    >
      <ArrowLeft size={16} className="mr-1" aria-hidden="true" />
      Back
    </Button>
  </div>
);

type TeamMatches = ReturnType<typeof useTeamMatches>;

interface TeamFiguresColumnProps {
  team: TeamDetail;
  teamId: string | undefined;
  nextMatch: TeamMatches['upcomingMatches'][number] | undefined;
  failedCheck: LiveCheck | null;
  matchesError: TeamMatches['matchesError'];
  refetchMatches: TeamMatches['refetchMatches'];
  seasonResults: ReturnType<typeof useTeamSeasonResults>;
  correctionOf: ReturnType<typeof useChecksOfCard>['correctionOf'];
  currentCards: ReactNode;
  /** Where this team's season card opens. */
  cardPath: string;
  /** On a season card's page: the whole top is the Overview section, not this part. */
  isOnCardPage?: boolean;
  /** A season card stands above, with its record: last season is not told twice. */
  isUnderCard?: boolean;
}

/** One line of headline and its link: most phones need no more. */
const STORY_PLACE = <Skeleton className="h-[4.75rem] w-full" />;

/** The right-hand column at the top of the page: the next match and the figures. */
const TeamFiguresColumn = ({
  team,
  teamId,
  nextMatch,
  failedCheck,
  matchesError,
  refetchMatches,
  seasonResults,
  correctionOf,
  currentCards,
  cardPath,
  isOnCardPage = false,
  isUnderCard = false,
}: TeamFiguresColumnProps) => (
  <div className="space-y-2 md:space-y-4">
    {/* Match data failed to load: without this the page reads as "no matches". */}
    {matchesError && (
      <ErrorDisplay
        context="Match data"
        error={getUIErrorMessage(matchesError, 'Matches could not be loaded')}
        onRetry={() => {
          refetchMatches();
        }}
      />
    )}

    {nextMatch && teamId && (
      <NextMatchStrip match={nextMatch} teamId={teamId} failedCheck={failedCheck} />
    )}

    {/* 1. Performance Cards (always visible) */}
    {(!isUnderCard || hasCurrentResults(team)) && (
      <section id={isOnCardPage ? undefined : 'performance'} className="scroll-mt-20">
        {isUnderCard && (
          <p className="paper-kicker mb-1.5 text-xs text-muted-foreground">This season</p>
        )}
        {hasCurrentResults(team) || !teamId ? (
          currentCards
        ) : (
          <LastSeasonCards
            seasons={seasonResults.data}
            isLoading={seasonResults.isLoading}
            error={seasonResults.error}
            onRetry={() => {
              seasonResults.refetch().catch(() => undefined);
            }}
            fallback={currentCards}
            correctionOf={correctionOf}
            // Not on a card's own page: when that card could not be shown, neither can this.
            story={
              isOnCardPage
                ? undefined
                : (seasonId) => (
                    <Suspense fallback={STORY_PLACE}>
                      <LastSeasonStory
                        teamId={teamId}
                        seasonId={seasonId}
                        cardPath={cardPath}
                        placeholder={STORY_PLACE}
                      />
                    </Suspense>
                  )
            }
          />
        )}
      </section>
    )}

    {/* Compare lists no Hidden team, so its link would open an empty side. */}
    {!isHiddenDivisionName(team.divisionName) && (
      <Link
        to={`/compare?team1=${team.id}`}
        className="paper-mono flex min-h-11 items-center justify-between border-b border-border text-xs text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-current"
      >
        Compare with another team
        <span aria-hidden="true">→</span>
      </Link>
    )}
  </div>
);

const TeamDetailsPage = () => {
  const { teamId: teamParam } = useParams<{ teamId: string }>();
  const { teamId, isResolving } = useResolveTeamSlug(teamParam);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const scrollBehavior = useScrollBehavior();

  // The section a link named, read once at arrival. The sticky nav writes the
  // address as the reader moves down the page, and re-reading that would keep
  // reopening sections under them. UX audit T-03.
  const { hash: arrivalHash, key: locationKey, pathname } = useLocation();
  const [linkedSection] = useState(() => {
    const section = arrivalHash.replace('#', '');
    return LINKABLE_SECTIONS.includes(section) ? section : null;
  });

  const cardSeason = readCardSeason(searchParams.get('card'));
  // A place that the bracket denies is not on the season card, nor in its headline on
  // this page: no section repeats it. Without either, nothing was read and nothing is denied.
  const { deniedSeason, correctionOf } = useChecksOfCard(teamId, cardSeason ?? 'last');

  // Back and Forward land where the reader was, not at the section a link named.
  const isReturnVisit = useIsReturnVisit(`team:${teamParam}`);
  // One spot for each visit, as the sections: two visits can differ in height.
  useScrollRestoration(`/teams/${teamParam}:${locationKey}`, isReturnVisit);

  const { team, isLoading, error: teamError, refetch: refetchTeam } = useTeamDetails(teamId);
  // Last season's figures for the top cards. Started beside the team read, not
  // after it: while the team is unknown it may have no result this season (the
  // off-season), and waiting for the team made those cards arrive seconds late.
  // Off once the team turns out to have a result this season.
  const seasonResults = useTeamSeasonResults(teamId, !team || !hasCurrentResults(team));
  const {
    pastMatches,
    upcomingMatches,
    isLoadingMatches,
    matchesError,
    isMatchesError,
    refetchMatches,
  } = useTeamMatches(teamId);
  // Only a read that left nothing to show counts as failed here. After a failed
  // refresh the page keeps the matches it has, and an empty answer stays empty.
  const matchesLoadError = isMatchesError ? matchesError : null;
  const { nextMatch, failedCheck } = useTeamNextMatch(upcomingMatches);
  useRecordFollowsResults(pastMatches, isLoadingMatches);
  const { rankings } = useTeamRankings();
  // The same options useResolveTeamSlug passes, deliberately: same cache key, so
  // arriving by the readable name costs nothing extra, and the same array in the
  // same order, so the canonical below cannot disagree with where that address
  // actually leads.
  const {
    data: allTeams,
    error: teamsError,
    refetch: refetchTeams,
  } = useTeamsQuery({ includeHidden: true });

  const { teamRank, teamRanking, totalTeams } = getTeamRankInfo(rankings, teamId);

  const breadcrumbs = useMemo(
    () => [
      { label: 'Home', href: '/' },
      { label: 'Teams', href: '/teams' },
      { label: team?.name || 'Loading...' },
    ],
    [team?.name]
  );

  logTeamRender(team);

  // The team arrives after the first render, and the sections only exist once
  // it has, so the scroll waits for it. It runs once: a later render must not
  // drag the reader back up the page.
  const hasScrolledToLinkedSection = useRef(false);
  useEffect(() => {
    if (!linkedSection || isReturnVisit || hasScrolledToLinkedSection.current) return;
    if (isLoading || isLoadingMatches || isResolving || !team) return;

    const element = document.getElementById(linkedSection);
    if (!element) return;

    hasScrolledToLinkedSection.current = true;
    // scroll-mt-20 on each section keeps the heading clear of the header.
    element.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
  }, [
    linkedSection,
    isReturnVisit,
    isLoading,
    isLoadingMatches,
    isResolving,
    team,
    scrollBehavior,
  ]);

  /**
   * Go back through history rather than pushing the previous route again.
   *
   * Pushing made this a forward navigation, so the origin page mounted at the
   * top and a 100ms timer then smooth-scrolled back down. Popping lets
   * useScrollRestoration on the origin page restore the position it has been
   * tracking all along — more accurate than a snapshot taken at click time —
   * and it keeps the route-change scroll reset out of the way, since that
   * reset skips POP navigations.
   *
   * A direct or shared link has no page of ours behind it: the router gives its
   * first entry the key 'default', and going back from there leaves the site
   * (a blank page). Send that visitor to the teams list instead.
   */
  const handleBack = () => {
    // A team address typed by hand or opened from outside the app has the key
    // 'default'. A reload keeps the key the entry already had. Back goes to /teams
    // for those visitors too. That is intended. Picking other words on a season
    // card gives the entry a new key, but it stays number 0 of this visit.
    if (locationKey === 'default' || window.history.state?.idx === 0) {
      navigate('/teams');
      return;
    }
    navigate(-1);
  };

  if (isLoading || isLoadingMatches || isResolving) {
    return (
      <div className={PAGE_FRAME}>
        <Skeleton className="h-10 w-40 mb-4" />
        <Skeleton className="h-64 w-full rounded-lg mb-8" />
        <Skeleton className="h-8 w-60 mb-2" />
        <Skeleton className="h-24 w-full rounded-lg mb-4" />
      </div>
    );
  }

  // A failed fetch is not a missing team. Say so, and let the visitor retry.
  // Two fetches can fail:
  // - The teams list, which a readable-name address needs to find the row id.
  //   It has no team id until that list loads. A UUID address always has one,
  //   so this only fires for the readable name. A list we already hold means
  //   no match is a true "not found", even if a background refresh failed.
  // - The team itself. A NotFoundError there means the team is gone, not that
  //   the fetch failed, so it falls through to "Team Not Found" with no retry.
  const slugListError = !teamId && !allTeams ? teamsError : null;
  const teamFetchError = teamError && !team && !isNotFoundError(teamError) ? teamError : null;
  const loadError = slugListError ?? teamFetchError;
  if (loadError) {
    return (
      <div className={PAGE_FRAME}>
        <ErrorDisplay
          variant="card"
          className="mx-auto w-full max-w-md"
          context="Loading this team"
          error={getUIErrorMessage(loadError, 'We could not load this team')}
          onRetry={() => {
            if (slugListError) {
              refetchTeams();
            } else {
              refetchTeam();
            }
          }}
        />
        <div className="mt-4 text-center">
          <Button variant="ghost" onClick={() => navigate('/teams')}>
            Back to Teams
          </Button>
        </div>
      </div>
    );
  }

  if (!team) {
    return (
      <div className={cn(PAGE_FRAME, 'text-center')}>
        <h1 className="text-2xl font-bold mb-4">Team Not Found</h1>
        <p className="mb-4">The team you&apos;re looking for doesn&apos;t exist.</p>
        <Button onClick={() => navigate('/teams')}>Back to Teams</Button>
      </div>
    );
  }

  const winPct = toPercent(team.win_percentage);
  const gamePct = toPercent(team.game_win_percentage);
  const { matchesOpen, careerOpen } = teamSectionsOpen({
    matchesFailed: Boolean(matchesLoadError),
    playedCount: pastMatches.length,
    linkedSection,
  });
  const past = hasCurrentResults(team) ? undefined : teamPast(seasonResults.data);
  const sweepStats = calculateSweepRate(teamId || '', pastMatches);
  const clutchRecord = calculateClutchRecord(teamId || '', pastMatches);

  // Built from the team, not from teamParam: the visitor may have arrived at
  // either the readable name or the row id, and echoing that back had each form
  // of the same page declare itself the original.
  const canonicalPath = toTeamCanonicalPath(team, allTeams);
  const seo = buildTeamSeo(team, canonicalPath);

  const header = (
    <TeamHeader team={team} winPercentage={winPct.toFixed(1)} pastMatches={pastMatches} />
  );
  const currentCards = (
    <TeamPerformanceCards
      powerScore={team.power_score ?? null}
      rank={teamRank}
      totalTeams={totalTeams}
      rankChange={teamRanking?.rankChange}
      wins={team.wins ?? 0}
      losses={team.losses ?? 0}
    />
  );

  // Another address of this team, so its card is a page of its own to the scroll and focus
  // rules, which go by the path. A team whose name leads to another team has only its id:
  // there the last slash makes the difference.
  const idPath = `/teams/${team.id}`;
  const cardPath =
    [idPath, canonicalPath, `${idPath}/`].find((path) => path !== pathname) ?? idPath;

  const figures = (card: Pick<TeamFiguresColumnProps, 'isOnCardPage' | 'isUnderCard'> = {}) => (
    <TeamFiguresColumn
      team={team}
      teamId={teamId}
      nextMatch={nextMatch}
      failedCheck={failedCheck}
      matchesError={matchesLoadError}
      refetchMatches={refetchMatches}
      seasonResults={seasonResults}
      correctionOf={correctionOf}
      currentCards={currentCards}
      cardPath={cardPath}
      {...card}
    />
  );

  return (
    <DeniedSeasonContext.Provider value={deniedSeason}>
      <SeoHead
        title={`${team.name} | 717REC Cornhole League`}
        description={seo.description}
        path={canonicalPath}
        jsonLd={seo.jsonLd}
      />
      <TeamDetailsStickyNav />
      <div className={cn(PAGE_FRAME, 'space-y-2 md:space-y-4')}>
        {/* Breadcrumbs - full version on desktop */}
        <div className="hidden md:block">
          <PageBreadcrumbs items={breadcrumbs} className="mb-4" />
        </div>

        {/* Back button on phones only: desktop has the breadcrumbs above. */}
        <MobileBackButton onBack={handleBack} />

        {/* The top of the page. When this box is 64rem wide or more, two
            columns: the team on the left, its next match and figures on the
            right, so the record is in the first screen on a desktop. The page
            order does not change, so neither do the reading and Tab order. */}
        <div className="@container">
          {cardSeason ? (
            // The card is lazy, so the section the bar looks for stands around it.
            <section id="performance" className="scroll-mt-20">
              <Suspense fallback={<Skeleton className="h-[36rem] w-full" />}>
                <TeamSeasonCard
                  team={team}
                  season={cardSeason}
                  header={header}
                  figures={(isUnderCard) => figures({ isOnCardPage: true, isUnderCard })}
                />
              </Suspense>
            </section>
          ) : (
            <div className="space-y-2 md:space-y-4 @5xl:grid @5xl:grid-cols-2 @5xl:items-center @5xl:gap-x-8 @5xl:space-y-0">
              {/* Hero Section */}
              {header}
              {figures()}
            </div>
          )}
        </div>

        {/* 2. Roster - always open, no toggle */}
        <PlayerList players={team.players || []} />

        {/* 2b. Live-scoring player stats (renders only once data exists) */}
        <TeamPlayerStatsSection teamId={teamId} />

        {/* 3. Stats & Report Card - combined, default closed */}
        <TeamStatsSection
          defaultOpen={linkedSection === 'stats'}
          team={team}
          teamId={teamId}
          winPct={winPct}
          gamePct={gamePct}
          teamRank={teamRank}
          totalTeams={totalTeams}
          teamRanking={teamRanking}
          sweepStats={sweepStats}
          clutchRecord={clutchRecord}
          hasPastSeasons={hasCurrentResults(team) || past !== undefined}
        />

        {/* 4. Matchups & Rivalries - combined, default closed */}
        <TeamMatchupsSection
          teamId={teamId}
          teamName={team.name}
          defaultOpen={linkedSection === 'h2h'}
        />

        {/* 5. Match History - open by default: it is the section a player came
            for, and it used to cost a tap. UX audit T-03. Closed when the team
            has played no match this season, unless a link named it. */}
        <TeamMatchHistorySection
          matches={pastMatches}
          isLoading={isLoadingMatches || seasonResults.isLoading}
          hasError={Boolean(matchesLoadError)}
          past={past}
          teamId={teamId}
          defaultOpen={matchesOpen}
        />

        {/* 6. Career & Achievements - combined, default closed; open when the
            team has played no match this season and no link named a section. */}
        <TeamCareerSection teamId={teamId} defaultOpen={careerOpen} />
      </div>
    </DeniedSeasonContext.Provider>
  );
};

/**
 * Moving from one team's page to another is a fresh arrival, so nothing the
 * reader left behind on the previous team should follow them. The page reads
 * the section a link named once at mount (UX audit T-03) and each section seeds
 * its own open state once, so without a key the router would hand the next team
 * the last team's open sections. Keying on the address restarts the page.
 */
const TeamDetails = () => {
  const { teamId: teamParam } = useParams<{ teamId: string }>();
  // The div is the paper ground.
  return (
    <div className="paper-ground min-h-screen supports-[height:100dvh]:min-h-dvh overflow-x-clip py-3 pb-6 md:py-5 px-1 sm:px-3 md:px-4 lg:px-5">
      <TeamDetailsPage key={teamParam} />
    </div>
  );
};

export default TeamDetails;
