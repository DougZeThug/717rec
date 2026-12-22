import { format } from 'date-fns';
import {
  type ComponentProps,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import PageLayout from '@/components/layout/PageLayout';
import DeleteMatchDialog from '@/components/schedule/DeleteMatchDialog';
import type MatchFormDialog from '@/components/schedule/MatchFormDialog';
import ScheduleContent from '@/components/schedule/ScheduleContent';
import ScheduleContentSkeleton from '@/components/schedule/ScheduleContentSkeleton';
import ScheduleHeader from '@/components/schedule/ScheduleHeader';
import ScheduleToolbar from '@/components/schedule/ScheduleToolbar';
import SeasonNotice from '@/components/schedule/SeasonNotice';
import YourNight from '@/components/schedule/YourNight';
import SeoHead from '@/components/seo/SeoHead';
import { DeferredForm } from '@/components/shared/DeferredForm';
import { createFormLoader } from '@/components/shared/formLoader';
import { ErrorDisplay } from '@/components/ui/error-display';
import { useLinkedMatch } from '@/hooks/scheduling/useLinkedMatch';
import { useScheduleFiltering } from '@/hooks/scheduling/useScheduleFiltering';
import { useScheduleUrlState } from '@/hooks/scheduling/useScheduleUrlState';
import { useScrollToLinkedMatch } from '@/hooks/scheduling/useScrollToLinkedMatch';
import { useSeasonPhase } from '@/hooks/scheduling/useSeasonPhase';
import { useTeamsQuery } from '@/hooks/teams';
import { useMatchDates } from '@/hooks/useMatchDates';
import { useMatchManagement } from '@/hooks/useMatchManagement';
import { useMatchTimeslots } from '@/hooks/useMatchTimeslots';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { useScheduleData } from '@/hooks/useScheduleData';
import { useScheduleTabs } from '@/hooks/useScheduleTabs';
import useScrollRestoration from '@/hooks/useScrollRestoration';
import { useTimeslotDates } from '@/hooks/useTimeslotDates';
import { Match } from '@/types';
import { buildBreadcrumbJsonLd } from '@/utils/breadcrumbJsonLd';
import { normalizeDate } from '@/utils/dateNormalization';
import { leagueDayDate, leagueTodayKey } from '@/utils/leagueNight';
import { scheduleLog } from '@/utils/logger';
import { countNight } from '@/utils/schedule/leagueNights';
import { nightOutlook } from '@/utils/schedule/nightOutlook';
import {
  nextNightToPlay,
  openingNight,
  type SlotNights,
  upcomingThursdayKey,
} from '@/utils/schedule/openingNight';

// Only an admin opens the match form. Its form library, date picker and
// select load when it is first opened, not with the public page.
const matchForm = createFormLoader(() =>
  import('@/components/schedule/MatchFormDialog').then((m) => m.default)
);

type MatchFormProps = ComponentProps<typeof MatchFormDialog>;

interface ScheduleMatchFormProps extends Omit<MatchFormProps, 'teams' | 'onSubmit'> {
  /** The form was asked for once in this visit. */
  wasRequested: boolean;
  /** Undefined until they have loaded. */
  teams: MatchFormProps['teams'] | undefined;
  onCreate: MatchFormProps['onSubmit'];
  onUpdate: MatchFormProps['onSubmit'];
}

/** The admin's match form. Mounted from its first opening on, so it can animate closed. */
const ScheduleMatchForm = ({
  wasRequested,
  teams,
  onCreate,
  onUpdate,
  ...form
}: ScheduleMatchFormProps) =>
  form.isOpen || wasRequested ? (
    <DeferredForm loader={matchForm} name="match form" open={form.isOpen} onDismiss={form.onClose}>
      {(MatchForm) => (
        <MatchForm {...form} teams={teams || []} onSubmit={form.match ? onUpdate : onCreate} />
      )}
    </DeferredForm>
  ) : null;

// One shared empty list. A fresh `[]` each render made useMatchManagement
// reset its state on every render while matches load, looping forever.
const NO_MATCHES: Match[] = [];

/** 'yyyy-MM-dd' to a local-midnight Date. */
const dayKeyToDate = leagueDayDate;

const Schedule = () => {
  // Match data includes team details via JOIN - no separate teams query needed for display
  const {
    matchesData,
    matchesLoading,
    matchesError,
    matchesErrorMessage,
    refetchMatches,
    matchesUpdatedAt,
    matchesFetching,
    upcomingMatches,
    completedMatches,
  } = useScheduleData();

  // Nights that have matches
  const matchDates = useMatchDates(matchesData);

  // Nights whose timeslots are posted, even when no match row exists yet. On
  // league night the slots go up before any match is created, so the night
  // band and the opening night below must know about them or the page opens on last week.
  const {
    timeslotDates,
    isLoading: timeslotDatesLoading,
    error: timeslotDatesError,
    refetch: refetchTimeslotDates,
  } = useTimeslotDates();

  // An empty list from a read that failed is not a season with nothing posted.
  const slotNights = useMemo<SlotNights>(() => {
    if (timeslotDatesLoading) return 'loading';
    return timeslotDatesError ? 'failed' : timeslotDates;
  }, [timeslotDates, timeslotDatesLoading, timeslotDatesError]);

  const firstMatchNight = useMemo(() => [...matchDates].sort()[0] ?? null, [matchDates]);

  // Every night the page knows about: matches or posted timeslots.
  const scheduleDates = useMemo(() => {
    const dates = new Set(matchDates);
    timeslotDates.forEach((key) => dates.add(key));
    return dates;
  }, [matchDates, timeslotDates]);
  const sortedNights = useMemo(() => [...scheduleDates].sort(), [scheduleDates]);
  const todayKey = leagueTodayKey();
  const hasNightAhead = sortedNights.some((night) => night > todayKey);

  // One small extra read (shared with Home, kept ten minutes), two when no
  // season runs: where the league is, and where the season starts, so the
  // band's arrows do not walk into the season before.
  const season = useSeasonPhase();

  // The night a visit with no date opens on, from what has loaded so far. Null
  // while it cannot tell: the page then holds the upcoming Thursday as a guess.
  const findOpeningNight = () => (matchesLoading ? null : openingNight(matchesData, slotNights));

  // The night and the search text live in the address, so a week can be linked
  // to and neither resets on the way back. See UX audit SC-04.
  const {
    selectedDate,
    setSelectedDate,
    searchTerm,
    setSearchTerm,
    nightStatus,
    visit,
    division,
    setDivision,
    team: teamFilter,
    setTeam: setTeamFilter,
    clearFilters,
    slot: openSlot,
    setSlot,
  } = useScheduleUrlState(() => dayKeyToDate(findOpeningNight() ?? upcomingThursdayKey()));
  const nightKey = format(selectedDate, 'yyyy-MM-dd');

  // Wait for the matches, and for the posted nights while the night is still a
  // guess: an empty Thursday must not show before the page moves off it. Teams
  // are lazy loaded for the form.
  // An empty match list also waits for what explains it: the season, and
  // between seasons the posted nights. In a season there are matches, so a
  // league night never waits for those.
  const waitsForSeason =
    matchesData?.length === 0 &&
    (season.isLoading || (season.phase === 'between' && timeslotDatesLoading));
  const isLoading =
    matchesLoading || waitsForSeason || (nightStatus === 'guess' && timeslotDatesLoading);

  // The time group the reader opened last, kept in the address so Back opens
  // it again. Closing it forgets it. Stable, so the memoised timeslot list
  // does not redraw for it.
  const handleSlotToggle = useCallback(
    (timeSlot: string, open: boolean) => {
      setSlot((current) => {
        if (open) return timeSlot;
        return current === timeSlot ? null : current;
      });
    },
    [setSlot]
  );

  // Log date for debugging
  useEffect(() => {
    scheduleLog('Current selected date:', {
      selectedDate,
      selectedDateString: selectedDate.toString(),
      selectedDateIso: selectedDate.toISOString(),
      normalizedDate: normalizeDate(selectedDate, 'Schedule'),
    });
  }, [selectedDate]);

  // The nights either side of today, for the empty state's two ways out. Not from
  // the all-status matchDates set: a night whose matches have not been played yet
  // is not a night with results to look at. Both count today, so tonight is never
  // skipped for next week. Keyed on day strings so the Dates handed downstream
  // stay referentially stable between renders.
  const lastPlayedKey = useMemo(() => {
    // completedMatches is sorted most-recent-first by useScheduleData.
    return (
      completedMatches
        .flatMap((match) => {
          // A date that cannot be read is not a night the page can open on.
          const key = getMatchDateKey(match);
          return key ? [key] : [];
        })
        .find((key) => key <= todayKey) ?? null
    );
  }, [completedMatches, todayKey]);

  const nextScheduledKey = useMemo(
    () => nextNightToPlay(matchesData, timeslotDates),
    [matchesData, timeslotDates]
  );

  const lastPlayedDate = useMemo(
    () => (lastPlayedKey ? dayKeyToDate(lastPlayedKey) : null),
    [lastPlayedKey]
  );
  const nextScheduledDate = useMemo(
    () => (nextScheduledKey ? dayKeyToDate(nextScheduledKey) : null),
    [nextScheduledKey]
  );

  // What the night on screen holds, from the stable query data (see above).
  const night = useMemo(() => countNight(matchesData, nightKey), [matchesData, nightKey]);
  const nightHasSlots = timeslotDates.includes(nightKey);
  // Every match row is of the active season, so its first night says where that
  // season is when the season read is slow or failed. With neither, the next
  // season's first day: its opening night can have timeslots before an admin
  // makes the season active.
  const seasonStart = season.activeStart ?? firstMatchNight ?? season.nextStart;
  const outlook = nightOutlook(nightKey, season.phase, seasonStart, todayKey);
  // In the playoffs the nights to come are in the bracket, not here.
  const nightsUnsure = !matchesData || !Array.isArray(slotNights);
  const knowsAllNights = !nightsUnsure && (season.phase === 'season' || season.phase === 'between');

  // A shared link to one match (`#match-<id>`) opens its night, and the tab
  // that holds it.
  const { linkedMatchId, linkedNight, linkedTab, isReturning, restoresScroll } = useLinkedMatch(
    matchesData,
    nightKey
  );
  useScrollRestoration('/schedule', restoresScroll);

  // The upcoming Thursday is only a guess while the data loads. Once it is there,
  // move off the guess to the night the page should open on, once per visit: a
  // night that is `settled` is never moved, so this cannot fight a date the
  // reader picked, and cannot loop. A date in the address counts as picked, so a
  // shared link is never moved off the night it named. See UX audit SC-01. The
  // one exception is a link to a match: its night is where the match is, not
  // where the address says or the guess lands.
  // A visit that starts with the data already there (the Schedule link, while
  // the page is open) gets the same night from useScheduleUrlState at once.
  // A layout effect, so the guess is never painted once the data is there.
  useLayoutEffect(() => {
    if (matchesLoading || nightStatus === 'settled') return;
    // No matches yet (a first read that failed): the link still waits for them.
    if (linkedMatchId && !matchesData) return;
    const opening = linkedNight ?? (nightStatus === 'named' ? nightKey : findOpeningNight());
    if (opening) setSelectedDate(dayKeyToDate(opening), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- findOpeningNight is made each render, from the values listed here
  }, [matchesLoading, matchesData, slotNights, nightStatus, nightKey, linkedMatchId, linkedNight]);

  const {
    timeslots: nightSlots,
    groupedTimeslots,
    isLoading: timeslotsLoading,
    error: timeslotsError,
    refetch: refetchTimeslots,
  } = useMatchTimeslots(selectedDate);

  const retryTimeslots = () =>
    Promise.all([refetchTimeslots(), timeslotDatesError ? refetchTimeslotDates() : null]);

  // The night the reader chose with the arrows or the calendar. Any other night
  // on screen is the page's own choice, and its tab is picked by that rule. With
  // its visit, so opening the page anew on that night is the page's choice again.
  const [handPicked, setHandPicked] = useState<string | null>(null);

  const { activeTab, handleTabChange } = useScheduleTabs({
    visit,
    nightKey,
    ready: Boolean(matchesData) && !isLoading,
    night,
    hasSlots: nightHasSlots,
    slotsLoading: slotNights === 'loading',
    slotsFailed: slotNights === 'failed',
    pickedByHand: handPicked === `${visit} ${nightKey}`,
    linkedTab,
    isReturning,
  });

  // After useScheduleTabs: the card may only appear once the night and the tab
  // have settled.
  useScrollToLinkedMatch(matchesLoading, `${nightKey} ${activeTab}`, !isReturning);

  // Lazy load teams only when form dialog is open (for team selection dropdown)
  const [shouldLoadTeams, setShouldLoadTeams] = useState(false);
  const { data: teams, isLoading: teamsLoading } = useTeamsQuery({
    enabled: shouldLoadTeams,
  });

  const {
    matches: _matches,
    editingMatch,
    isFormOpen,
    deleteMatchId,
    isDeleting,
    isUpdating,
    isCreating,
    setEditingMatch,
    setIsFormOpen,
    setDeleteMatchId,
    handleCreateMatch,
    handleUpdateMatch,
    handleDeleteMatch,
  } = useMatchManagement(matchesData ?? NO_MATCHES);

  // Trigger teams loading when form is about to open
  const handleOpenForm = (match?: typeof editingMatch) => {
    setShouldLoadTeams(true);
    if (match) {
      setEditingMatch(match);
    }
    setIsFormOpen(true);
  };

  // Handle date selection with proper normalization
  // Stripping the time of day is the hook's job now: it owns the date, and the
  // address it writes carries the local day. All that is left here is recording
  // that the reader chose the night, for the tab rule.
  const handleDateSelect = (date: Date) => {
    scheduleLog('Date selection changed:', date);
    const key = format(date, 'yyyy-MM-dd');
    setHandPicked(`${visit} ${key}`);
    // Another night starts from its own first time group, so the kept one goes.
    if (key !== nightKey) setSlot(null);
    setSelectedDate(date);
  };

  // The line under the list that opens a night with scores missing: the band is
  // far above it, and the pressed line may go away. So the date takes the focus,
  // and comes into view, or nothing would seem to happen.
  const dateRef = useRef<HTMLHeadingElement>(null);
  const scrollBehavior = useScrollBehavior();
  const handleOpenNight = (date: Date) => {
    handleDateSelect(date);
    dateRef.current?.focus({ preventScroll: true });
    dateRef.current?.scrollIntoView({ behavior: scrollBehavior });
  };

  // Division chips and "my team" (UX audit SC-02), plus the search box.
  const {
    divisionOptions,
    myTeamId,
    selectedDivision,
    isMyTeamOn,
    filteredMatches,
    visibleTimeslots,
  } = useScheduleFiltering({
    division,
    team: teamFilter,
    matches: activeTab === 'upcoming' ? upcomingMatches : completedMatches,
    searchTerm,
    groupedTimeslots,
  });

  const handleCreateMatchAdapter = (matchData: Omit<Match, 'id'>) =>
    handleCreateMatch(matchData, teams || []);
  const handleUpdateMatchAdapter = (matchData: Omit<Match, 'id'>) =>
    handleUpdateMatch(matchData, teams || []);
  const handleDeleteMatchAdapter = () => handleDeleteMatch(teams || []);

  const scheduleJsonLd = useMemo(() => {
    const items = (upcomingMatches ?? []).slice(0, 20).map((match, idx) => {
      const name1 = match.team1Details?.name ?? 'TBD';
      const name2 = match.team2Details?.name ?? 'TBD';
      const status =
        match.status === 'postponed'
          ? 'https://schema.org/EventPostponed'
          : match.status === 'canceled'
            ? 'https://schema.org/EventCancelled'
            : 'https://schema.org/EventScheduled';
      return {
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': 'SportsEvent',
          name: `${name1} vs ${name2}`,
          sport: 'Cornhole',
          eventStatus: status,
          ...(match.date ? { startDate: match.date } : {}),
          ...(match.location ? { location: { '@type': 'Place', name: match.location } } : {}),
          homeTeam: { '@type': 'SportsTeam', name: name1 },
          awayTeam: { '@type': 'SportsTeam', name: name2 },
          organizer: { '@type': 'SportsOrganization', name: '717REC' },
        },
      };
    });
    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: '717REC upcoming matches',
      itemListElement: items,
    };
  }, [upcomingMatches]);

  const breadcrumbJsonLd = useMemo(
    () =>
      buildBreadcrumbJsonLd([
        { name: 'Home', path: '/' },
        { name: 'Schedule', path: '/schedule' },
      ]),
    []
  );

  // The loading and the loaded view draw the same row, so nothing jumps.
  const toolbar = (
    <ScheduleToolbar
      activeTab={activeTab}
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      options={divisionOptions}
      division={division}
      onDivisionChange={setDivision}
      team={teamFilter}
      onTeamChange={setTeamFilter}
      showMyTeam={myTeamId !== null}
      selectedDivision={selectedDivision}
      isMyTeamOn={isMyTeamOn}
      onClear={clearFilters}
    />
  );

  return (
    <PageLayout>
      <SeoHead
        title="Schedule | 717REC Cornhole League"
        description="Upcoming and recent 717REC cornhole matches, weekly timeslots, and matchups by date."
        path="/schedule"
        jsonLd={[scheduleJsonLd, breadcrumbJsonLd]}
      />
      <div className="max-w-7xl mx-auto font-inter">
        <ScheduleHeader
          nightKey={nightKey}
          onDateSelect={handleDateSelect}
          dateRef={dateRef}
          nights={sortedNights}
          nightsUnsure={nightsUnsure}
          seasonStart={season.activeStart}
          updatedAt={matchesUpdatedAt}
          isRefreshing={matchesFetching}
          onRefresh={() => {
            refetchMatches();
          }}
          refreshFailed={matchesError}
        />

        <YourNight
          nightKey={nightKey}
          outlook={outlook}
          matches={matchesData}
          matchesLoading={isLoading}
          slots={nightSlots}
          slotsLoading={timeslotsLoading}
          slotsFailed={Boolean(timeslotsError)}
        />

        <h2 className="sr-only">League matches</h2>
        {/* Matches section with Timeslots tab */}
        {/* The error card only when there is nothing to show. A refetch that
            fails after a good load keeps the matches and sets the error beside
            them; the matches stay, and the header's "Updated" line says the
            refresh failed. This page refetches on focus and every minute on
            league night, so one blip on venue wifi used to blank the night. */}
        {isLoading ? (
          <ScheduleContentSkeleton activeTab={activeTab} toolbar={toolbar} />
        ) : matchesError && !matchesData ? (
          <ErrorDisplay
            variant="card"
            context="Loading schedule"
            error={matchesErrorMessage ?? 'Failed to load schedule.'}
            onRetry={() => refetchMatches()}
          />
        ) : (
          <ScheduleContent
            activeTab={activeTab}
            setActiveTab={handleTabChange}
            toolbar={toolbar}
            notice={
              <SeasonNotice
                phase={season.phase}
                nextStart={season.nextStart}
                nothingAhead={matchesData?.length === 0 && !hasNightAhead}
              />
            }
            filteredMatches={filteredMatches}
            selectedDate={selectedDate}
            night={night}
            outlook={outlook}
            knowsAllNights={knowsAllNights}
            showAllNights={isMyTeamOn || searchTerm.trim() !== ''}
            groupedTimeslots={visibleTimeslots}
            hasAnyTimeslots={nightHasSlots || Object.keys(groupedTimeslots).length > 0}
            hasFilters={isMyTeamOn || selectedDivision !== null}
            onClear={clearFilters}
            searchTerm={searchTerm}
            timeslotsLoading={timeslotsLoading}
            timeslotsFailed={Boolean(timeslotsError)}
            onRetryTimeslots={retryTimeslots}
            lastPlayedDate={lastPlayedDate}
            nextScheduledDate={nextScheduledDate}
            onDateSelect={handleDateSelect}
            onOpenNight={handleOpenNight}
            onEditMatch={(match) => handleOpenForm(match)}
            onDeleteMatch={(matchId) => setDeleteMatchId(matchId)}
            openSlot={openSlot}
            onSlotToggle={handleSlotToggle}
          />
        )}
      </div>

      <ScheduleMatchForm
        wasRequested={shouldLoadTeams}
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        match={editingMatch}
        teams={teams}
        onCreate={handleCreateMatchAdapter}
        onUpdate={handleUpdateMatchAdapter}
        isLoadingTeams={teamsLoading}
        isUpdating={isUpdating}
        isCreating={isCreating}
      />

      <DeleteMatchDialog
        isOpen={deleteMatchId !== null}
        onClose={() => setDeleteMatchId(null)}
        onConfirm={handleDeleteMatchAdapter}
        isDeleting={isDeleting}
      />
    </PageLayout>
  );
};

export default Schedule;
