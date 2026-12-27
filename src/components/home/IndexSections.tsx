import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';

import HeroCardSkeleton from '@/components/hero/HeroCardSkeleton';
import { pickHomeRecapEdition } from '@/components/home/homeRecapEdition';
import MyMatchesSection, { OffSeasonCareerLine } from '@/components/home/MyMatchesSection';
import type { TeamInfo } from '@/components/home/myMatchesTypes';
import MyNextMatchSkeleton from '@/components/home/MyNextMatchSkeleton';
import { ownScoreActionIds } from '@/components/home/ownScoreActions';
import PendingScoresCard from '@/components/home/PendingScoresCard';
import PublishedRecapCard from '@/components/home/PublishedRecapCard';
import TeamOfTheWeekCard from '@/components/home/TeamOfTheWeekCard';
import TeamOfTheWeekSkeleton from '@/components/home/TeamOfTheWeekSkeleton';
import WeeklyRecapCard from '@/components/home/WeeklyRecapCard';
import { hasVisibleMovers } from '@/components/home/weeklyRecapMovers';
import WeeklyRecapSkeleton from '@/components/home/WeeklyRecapSkeleton';
import { CompactSectionErrorsHiddenContext } from '@/components/ui/compactSectionErrors';
import { SectionError } from '@/components/ui/SectionError';
import { useHeroCards } from '@/hooks/useHeroCards';
import { useHomeLoadFailures } from '@/hooks/useHomeLoadFailures';
import { useMyNextMatch } from '@/hooks/useMyNextMatch';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';
import { usePublishedRecapEdition } from '@/hooks/useRecapEditions';
import { useConfirmationSeason } from '@/hooks/useSeasonParticipation';
import { useActiveSeason, usePlayoffActiveSeason } from '@/hooks/useSeasons';
import { useTeams } from '@/hooks/useTeams';
import { useWeeklyPowerScoreTrends } from '@/hooks/useWeeklyPowerScoreTrends';
import { useWeeklyRecap } from '@/hooks/useWeeklyRecap';
import type { WeeklyRecapData } from '@/services/weeklyRecap/WeeklyRecapService';
import type { WeeklyPowerScoreTrend } from '@/types/powerScoreSnapshot';
import { pickTeamOfTheWeek } from '@/utils/powerScore/pickTeamOfTheWeek';
import { teamHasNoGames } from '@/utils/standings/noGamesYet';

/*
 * The home page sections, one component each. They used to sit in the page
 * itself, which made `Index` one long list of loading, error and empty
 * branches. Each section now owns its own data hook, so the page only decides
 * the order. Sections that share a query (Team of the Week and the Weekly
 * Recap both read the weekly trends) ask for it with the same key, and
 * TanStack Query fetches it once.
 */

// Lazy load components that use framer-motion to defer vendor-motion chunk and improve TTI
const HeroCard = lazy(() => import('@/components/hero/HeroCard'));
const ParticipationHeroCard = lazy(() => import('@/components/hero/ParticipationHeroCard'));
// Lazy: it brings the bracket reader, and shows only during the playoffs.
const PlayoffRunCard = lazy(() => import('@/components/home/PlayoffRunCard'));
const ContactCard = lazy(() => import('@/components/home/ContactCard'));
const TopTeams = lazy(() => import('@/components/home/TopTeams'));

const TEAMS_PLACEHOLDER = (
  <div className="animate-pulse bg-muted/30 rounded-lg" style={{ minHeight: '280px' }} />
);

/**
 * Whether the Weekly Recap has anything to draw. hasData counts upsets and hot
 * streaks only — the recap service never sees the power-score trends, which
 * arrive from their own hook — so a movers-only week has to be asked about
 * separately or the whole card is dropped and the movers fetched for it thrown
 * away. Must match WeeklyRecapCard's own empty check, which is why both call
 * hasVisibleMovers.
 */
const hasRecapToShow = (
  recap: WeeklyRecapData | undefined,
  risers: WeeklyPowerScoreTrend[],
  faller?: WeeklyPowerScoreTrend
): recap is WeeklyRecapData =>
  Boolean(recap && (recap.hasData || hasVisibleMovers(risers, faller)));

/**
 * One notice for an outage, above the first section.
 *
 * Each section says on its own line when it could not load. In an outage
 * several fail together, and the page stacked up to six of those lines. When
 * two or more reads have failed with nothing to show, this shows one notice
 * with one Try again (it refetches only those reads, no page reload) and hides
 * the per-section lines. Offline it adds nothing: the offline bar under the
 * header is the one notice, and the reads run again when the signal returns.
 */
export const HomeLoadFailures: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { failedCount, retryFailed } = useHomeLoadFailures();
  const isOnline = useOnlineStatus();
  // The reads start again on Try again (no error, loading), so the count drops
  // to 0 at once. Keep the notice and its focused button until they settle.
  const [retrying, setRetrying] = useState(false);
  const outage = failedCount >= 2 || retrying;
  const showNotice = outage && isOnline;
  const focusMainOnClose = useRef(false);

  const handleRetry = () => {
    focusMainOnClose.current = true;
    setRetrying(true);
    const stopRetrying = () => setRetrying(false);
    // Clears the busy state when the reads are back or fail.
    retryFailed().then(stopRetrying, stopRetrying);
  };

  // The notice (and the focused Try again in it) goes when the reads are back,
  // or when one read still fails and its own line takes over. Put focus on the
  // page's main landmark, as a route change does: the phone heading is hidden
  // and outside this notice. Only when focus was dropped: someone who moved on
  // keeps it.
  useEffect(() => {
    if (showNotice || !focusMainOnClose.current) return;
    focusMainOnClose.current = false;
    const active = document.activeElement;
    if (!active || active === document.body) {
      document.getElementById('main-content')?.focus({ preventScroll: true });
    }
  }, [showNotice]);

  return (
    <CompactSectionErrorsHiddenContext.Provider value={outage}>
      {showNotice && (
        <SectionError
          title="League info"
          headline="Some league info couldn’t load."
          message={null}
          onRetry={handleRetry}
          retrying={retrying}
        />
      )}
      {children}
    </CompactSectionErrorsHiddenContext.Provider>
  );
};

/** Dynamic hero cards from the database, shown prominently below the header. */
export const HeroCardsSection: React.FC = () => {
  const { data: heroCards, isLoading, isError, error, refetch } = useHeroCards();

  return (
    <>
      {isLoading ? (
        <HeroCardSkeleton />
      ) : (
        heroCards?.map((card) => (
          <Suspense key={card.id} fallback={<HeroCardSkeleton />}>
            <HeroCard card={card} />
          </Suspense>
        ))
      )}

      {/* Only when no list ever loaded: a failed refresh keeps what it had (even
          an empty list, a week with no announcements), with no message. */}
      {isError && heroCards === undefined && (
        <SectionError
          compact
          title="League announcements"
          error={error}
          onRetry={() => {
            refetch();
          }}
        />
      )}
    </>
  );
};

/**
 * The Your matches slot with no active season. Starting the playoffs makes the
 * season inactive, so this is the playoffs or the off-season: the team's place
 * in its bracket, or one quiet line to its career.
 */
const NoActiveSeasonSlot: React.FC<{ team: TeamInfo }> = ({ team }) => {
  const { data: playoffSeason, isLoadingError, refetch } = usePlayoffActiveSeason();
  if (isLoadingError) {
    return (
      <SectionError
        compact
        title="Your matches"
        onRetry={() => {
          refetch().catch(() => undefined);
        }}
      />
    );
  }
  if (playoffSeason === undefined) return <MyNextMatchSkeleton />;
  if (playoffSeason === null) return <OffSeasonCareerLine team={team} />;
  return (
    <Suspense fallback={<MyNextMatchSkeleton />}>
      <PlayoffRunCard team={team} seasonId={playoffSeason.id} />
    </Suspense>
  );
};

/** My Next Match(es) - shown for authenticated users with a team. */
export const MyNextMatchSection: React.FC = () => {
  const myNextMatch = useMyNextMatch();

  if (myNextMatch.isLoading) return <MyNextMatchSkeleton />;
  // A team whose only open match is overdue still gets the card, for the
  // "Score owed" line.
  const hasAnything = myNextMatch.matches.length > 0 || myNextMatch.overdueMatches.length > 0;
  if (!myNextMatch.hasTeamMembership || !hasAnything || !myNextMatch.myTeam) {
    // A failed load is not an off-season: say so. Matches held from an earlier
    // load still show (the branch below), so a failed refresh changes nothing.
    if (myNextMatch.isError) {
      return <SectionError compact title="Your matches" onRetry={myNextMatch.refetch} />;
    }
    // A team with no matches in a live season still shows nothing.
    if (myNextMatch.isOffSeason && myNextMatch.myTeam) {
      return <NoActiveSeasonSlot team={myNextMatch.myTeam} />;
    }
    return null;
  }

  return (
    <MyMatchesSection
      matches={myNextMatch.matches}
      myTeam={myNextMatch.myTeam}
      isPreviousMatches={myNextMatch.isPreviousMatches}
      isFinishedNight={myNextMatch.isFinishedNight}
      nextMatches={myNextMatch.nextMatches}
      overdueMatches={myNextMatch.overdueMatches}
    />
  );
};

/** Season Participation Card - shown when confirmation is open. */
export const ParticipationSection: React.FC = () => {
  const { data: confirmationSeason } = useConfirmationSeason();

  if (!confirmationSeason) return null;

  return (
    <Suspense fallback={<HeroCardSkeleton />}>
      <ParticipationHeroCard />
    </Suspense>
  );
};

export const TeamOfTheWeekSection: React.FC = () => {
  const { data, isLoading, isError, error, refetch } = useWeeklyPowerScoreTrends('up', 3);
  // One shared rule, so a saved recap edition and this card cannot name
  // different teams. See services/rankings/weeklyTrendsForWeek.
  const topGainer = pickTeamOfTheWeek(data?.trends ?? []);

  // Only with no data: a failed refresh keeps the card, with no message.
  if (isError && !data) {
    return (
      <SectionError
        compact
        title="Team of the Week"
        error={error}
        onRetry={() => {
          refetch();
        }}
      />
    );
  }
  if (isLoading) return <TeamOfTheWeekSkeleton />;
  if (topGainer === null || !data?.latestWeek) return null;

  return <TeamOfTheWeekCard trend={topGainer} weekNumber={data.latestWeek} />;
};

/**
 * Weekly Recap. A published edition wins when there is one, because it is what
 * the league chose to say about the week. With none, this falls back to exactly
 * the live card it always showed — which is also the rollback path if an
 * edition is unpublished.
 */
export const WeeklyRecapSection: React.FC = () => {
  const { data: trendData, isLoading: trendLoading } = useWeeklyPowerScoreTrends('up', 3);
  const { data: fallerData, isLoading: fallerLoading } = useWeeklyPowerScoreTrends('down', 1);
  const {
    data: recapData,
    isLoading: recapLoading,
    isError: recapFailed,
    error: recapError,
    refetch: refetchRecap,
  } = useWeeklyRecap();
  const { data: publishedRecap, isLoading: publishedRecapLoading } = usePublishedRecapEdition();
  const activeSeason = useActiveSeason();

  // The top riser is Team of the Week's, so the recap starts at the second.
  const topGainer = pickTeamOfTheWeek(trendData?.trends ?? []);
  const risers = (trendData?.trends ?? []).filter((t) => t.teamId !== topGainer?.teamId);
  const faller = fallerData?.trends?.[0];

  // Only with nothing to show: a failed refresh keeps the card, with no message.
  if (recapFailed && !publishedRecap && !recapData) {
    return (
      <SectionError
        compact
        title="Weekly recap"
        error={recapError}
        onRetry={() => {
          refetchRecap();
        }}
      />
    );
  }
  if (
    recapLoading ||
    trendLoading ||
    fallerLoading ||
    publishedRecapLoading ||
    activeSeason.isPending
  ) {
    return <WeeklyRecapSkeleton />;
  }
  // A published edition shows only for the active season (or, off-season,
  // dated); otherwise the automatic card describes the latest week.
  const shownEdition = pickHomeRecapEdition(
    publishedRecap,
    activeSeason.isError ? undefined : activeSeason.data
  );
  if (shownEdition) {
    return <PublishedRecapCard edition={shownEdition.edition} dated={shownEdition.dated} />;
  }
  if (!hasRecapToShow(recapData, risers, faller)) return null;

  return <WeeklyRecapCard data={recapData} risers={risers} faller={faller} />;
};

export const PendingScoresSection: React.FC = () => {
  const { matches, isLoading, failedToLoad, refetch } = usePendingScoresMatches();
  // A Score owed line in Your matches already has the same report form, so its
  // match is left out here. Other teams' rows, and everything a visitor sees,
  // stay as they were.
  const hiddenMatchIds = new Set(ownScoreActionIds(useMyNextMatch()));
  // A match can turn overdue while its report form is open here. Its row stays
  // until the form closes, so the typed text is not lost.
  const [openFormId, setOpenFormId] = useState<string | null>(null);
  const onFormOpenChange = useCallback((open: boolean, matchId: string) => {
    setOpenFormId((current) => {
      if (open) return matchId;
      return current === matchId ? null : current;
    });
  }, []);
  if (openFormId) hiddenMatchIds.delete(openFormId);

  // A failed load is not "no scores to report": say so, with Try again. It
  // used to hide, so a dropped connection looked like a quiet week.
  if (failedToLoad) {
    return (
      <SectionError
        compact
        title="Pending scores"
        onRetry={() => {
          refetch().catch(() => undefined);
        }}
      />
    );
  }
  const shownCount = matches.filter((match) => !hiddenMatchIds.has(match.id)).length;
  if (isLoading || shownCount === 0) return null;

  return <PendingScoresCard hiddenMatchIds={hiddenMatchIds} onFormOpenChange={onFormOpenChange} />;
};

/** Top teams by power score. */
export const TopTeamsSection: React.FC = () => {
  const { teams, isLoading, error, failedToLoad, fetchTeams } = useTeams();

  const topTeams = React.useMemo(() => {
    // Before the season's first game no team has a score, so the block is
    // left out instead of showing ten teams at 0-0. Once any team has played,
    // every team is listed as before.
    if (!teams?.length || teams.every(teamHasNoGames)) return [];
    return [...teams].sort((a, b) => (b.power_score ?? 0) - (a.power_score ?? 0)).slice(0, 10);
  }, [teams]);

  if (isLoading) return TEAMS_PLACEHOLDER;
  // The error only when the list never loaded. A failed refresh keeps the
  // teams it has, with no message, even when that list is empty. The Home
  // outage notice uses the same rule, so the two agree.
  const failed = failedToLoad;
  // Off-season: draw nothing rather than an empty block. A failed load still
  // shows its error with Try again.
  if (!failed && topTeams.length === 0) return null;

  return (
    <Suspense fallback={TEAMS_PLACEHOLDER}>
      <TopTeams teams={topTeams} error={failed ? error : null} onRetry={fetchTeams} />
    </Suspense>
  );
};

export const ContactSection: React.FC = () => (
  <Suspense fallback={<div className="h-32" />}>
    <ContactCard />
  </Suspense>
);
