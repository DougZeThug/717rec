import { format } from 'date-fns';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';

import PageLayout from '@/components/layout/PageLayout';
import DeleteMatchDialog from '@/components/schedule/DeleteMatchDialog';
import ScheduleContent from '@/components/schedule/ScheduleContent';
import ScheduleContentSkeleton from '@/components/schedule/ScheduleContentSkeleton';
import ScheduleHeader from '@/components/schedule/ScheduleHeader';
import ScheduleToolbar from '@/components/schedule/ScheduleToolbar';
import YourNight from '@/components/schedule/YourNight';
import SeoHead from '@/components/seo/SeoHead';
import { DeferredForm } from '@/components/shared/DeferredForm';
import { createFormLoader } from '@/components/shared/formLoader';
import { ErrorDisplay } from '@/components/ui/error-display';
import { useScheduleFiltering } from '@/hooks/scheduling/useScheduleFiltering';
import { useScheduleUrlState } from '@/hooks/scheduling/useScheduleUrlState';
import { useScrollToLinkedMatch } from '@/hooks/scheduling/useScrollToLinkedMatch';
import { useTeamsQuery } from '@/hooks/teams';
import { useMatchDates } from '@/hooks/useMatchDates';
import { useMatchManagement } from '@/hooks/useMatchManagement';
import { useMatchTimeslots } from '@/hooks/useMatchTimeslots';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import { useScheduleData } from '@/hooks/useScheduleData';
import { useScheduleTabs } from '@/hooks/useScheduleTabs';
import useScrollRestoration from '@/hooks/useScrollRestoration';
import { useActiveSeason } from '@/hooks/useSeasons';
import { useTimeslotDates } from '@/hooks/useTimeslotDates';
import { Match } from '@/types';
import { buildBreadcrumbJsonLd } from '@/utils/breadcrumbJsonLd';
import { normalizeDate } from '@/utils/dateNormalization';
import {
  leagueDayDate,
  leagueNightKey,
  leagueToday,
  leagueTodayKey,
  nextThursday,
} from '@/utils/leagueNight';
import { errorLog, scheduleLog } from '@/utils/logger';
import { isMatchCompleted, isMatchOpenForScoring } from '@/utils/matchStatus';
import { countNight } from '@/utils/schedule/leagueNights';

// Only an admin opens the match form. Its form library, date picker and
// select load when it is first opened, not with the public page.
const matchForm = createFormLoader(() =>
  import('@/components/schedule/MatchFormDialog').then((m) => m.default)
);

// One shared empty list. A fresh `[]` each render made useMatchManagement
// reset its state on every render while matches load, looping forever.
const NO_MATCHES: Match[] = [];

// The upcoming Thursday in league time (today when today is Thursday there),
// as local midnight on that day. League time, so a phone in Tokyo on Friday
// morning still opens on the Thursday night being played in Eastern.
const getUpcomingThursday = () => {
  const thursday = nextThursday();
  return new Date(thursday.getFullYear(), thursday.getMonth(), thursday.getDate());
};

/** 'yyyy-MM-dd' to a local-midnight Date. */
const dayKeyToDate = leagueDayDate;

/**
 * Every night holding a match the predicate accepts, oldest first.
 *
 * Takes the raw query data rather than the tab's lists, so the result is stable
 * enough to feed an effect that sets state. Nights are league nights, as in
 * useMatchDates: a match whose date cannot be read is not a night the page can
 * open on.
 */
const nightsMatching = (
  matches: Match[] | undefined,
  predicate: (match: Match) => boolean
): Date[] => {
  const keys = new Set<string>();

  matches?.forEach((match) => {
    if (!match.date || !predicate(match)) return;
    const key = leagueNightKey(match.date);
    if (key) keys.add(key);
    else errorLog('Failed to parse match date "%s"', match.date);
  });

  return [...keys].sort().map(dayKeyToDate);
};

const Schedule = () => {
  // The night and the search text live in the address, so a week can be linked
  // to and neither resets on the way back. See UX audit SC-04.
  const {
    selectedDate,
    setSelectedDate,
    searchTerm,
    setSearchTerm,
    hadDateInUrl,
    division,
    setDivision,
    team: teamFilter,
    setTeam: setTeamFilter,
    clearFilters,
    slot: openSlot,
    setSlot,
  } = useScheduleUrlState(getUpcomingThursday);
  const nightKey = format(selectedDate, 'yyyy-MM-dd');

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
  // band and the auto-pick below must know about them or the page opens on last week.
  const {
    timeslotDates,
    isLoading: timeslotDatesLoading,
    error: timeslotDatesError,
  } = useTimeslotDates();

  // Every night the page knows about: matches or posted timeslots.
  const scheduleDates = useMemo(() => {
    const dates = new Set(matchDates);
    timeslotDates.forEach((key) => dates.add(key));
    return dates;
  }, [matchDates, timeslotDates]);
  const sortedNights = useMemo(() => [...scheduleDates].sort(), [scheduleDates]);

  // One small extra read (shared with Home, kept ten minutes): where the
  // season starts, so the band's arrows do not walk into the season before.
  const { data: activeSeason } = useActiveSeason();

  // The nights the auto-pick below may land on, oldest first. matchDates holds
  // every night with any match row, called-off ones included, so it cannot tell
  // a night that was played from one that was called off — which is how the
  // page used to open on a cancellation. Both are keyed on matchesData, the
  // stable query data: upcomingMatches/completedMatches are rebuilt on every
  // render and must never feed an effect that sets state.
  const playedNights = useMemo(() => nightsMatching(matchesData, isMatchCompleted), [matchesData]);
  const scheduledNights = useMemo(
    () => nightsMatching(matchesData, isMatchOpenForScoring),
    [matchesData]
  );

  // Posted-timeslot nights, oldest first.
  const timeslotNights = useMemo(
    () => [...timeslotDates].sort().map(dayKeyToDate),
    [timeslotDates]
  );

  // The nights either side of today, for the empty state's two ways out. These
  // come from the played/scheduled splits rather than the all-status matchDates
  // set: a night whose matches have not been played yet is not a night with
  // results to look at. Keyed on day strings so the Dates handed downstream
  // stay referentially stable between renders.
  const lastPlayedKey = useMemo(() => {
    const todayKey = leagueTodayKey();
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
  }, [completedMatches]);

  const nextScheduledKey = useMemo(() => {
    const todayKey = leagueTodayKey();
    // upcomingMatches is sorted soonest-first by useScheduleData.
    //
    // Inclusive of today, to match lastPlayedKey above. A match that has not
    // been played yet is a night still to come even when it is tonight, so a
    // strict `>` here skipped it: the card pointed at next week instead of this
    // evening, and — when tonight was the only unplayed match left — printed
    // "No more league nights are on the schedule yet" on a league night.
    //
    // "Not played" is not the same as "still to play": upcomingMatches holds
    // every match without a result, called-off ones included. A night whose only
    // matches are canceled or postponed is not a night still to come, so it must
    // not be named as the next one.
    return (
      upcomingMatches
        .filter(isMatchOpenForScoring)
        .flatMap((match) => {
          // A date that cannot be read is not a night the page can open on.
          const key = getMatchDateKey(match);
          return key ? [key] : [];
        })
        .find((key) => key >= todayKey) ?? null
    );
  }, [upcomingMatches]);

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

  // A shared link to one match (`#match-<id>`) opens its night, and the tab
  // that holds it.
  const { hash, key: locationKey } = useLocation();
  const linkedMatchId = hash.startsWith('#match-') ? hash.slice('#match-'.length) : undefined;

  // Back, Forward or a reload onto an entry this visit made: the reader is
  // returning to a place they left, so their own scroll position wins. The
  // router gives an entry it never pushed the key 'default' (a link opened
  // from outside, or typed): that is a fresh arrival, and a link naming one
  // match is an explicit place to go, so its scroll to the card wins instead.
  const navigationType = useNavigationType();
  const isReturning = navigationType === 'POP' && locationKey !== 'default';
  useScrollRestoration('/schedule', isReturning || !linkedMatchId);

  const linkedMatch =
    linkedMatchId && !isReturning
      ? matchesData?.find((match) => match.id === linkedMatchId)
      : undefined;
  const linkedNight = linkedMatch ? getMatchDateKey(linkedMatch) : null;
  const linkedTab = linkedMatch && isMatchCompleted(linkedMatch) ? 'completed' : 'upcoming';

  // The date is guessed as "the upcoming Thursday" before any data exists. Once
  // the matches arrive, move off that guess if it turns out to be an empty
  // night: prefer the last night actually played, so a player opening the app
  // the morning after league night lands on results rather than a blank page.
  // Runs at most once, so it can never fight a date the user picked, and can
  // never loop. A date in the address counts as picked, so a shared link is
  // never moved off the night it named. See UX audit SC-01. The one exception
  // is a link to a match: its night is where the match is, not where the
  // address says or the guess lands.
  // A layout effect, so the guess is never painted once the data is there.
  const hasAutoPickedDate = useRef(false);

  useLayoutEffect(() => {
    if (hasAutoPickedDate.current || matchesLoading) return;
    if (linkedNight || hadDateInUrl) {
      // No matches yet (a first read that failed): the link still waits for them.
      if (linkedMatchId && !matchesData) return;
      hasAutoPickedDate.current = true;
      if (linkedNight && linkedNight !== nightKey) {
        setSelectedDate(dayKeyToDate(linkedNight), true);
      }
      return;
    }
    if (timeslotDatesLoading) return;
    // A failed read is not an empty season: leave the guess alone and let a
    // successful retry make the choice. The same holds for the posted slots —
    // an empty list from a read that failed is not a night with nothing on it,
    // and taken as one on league night it opened the page on last week.
    if (matchesError) return;
    if (timeslotDatesError) return;
    hasAutoPickedDate.current = true;

    // A night with posted timeslots is a real night, even with no match rows.
    if (scheduleDates.has(nightKey)) return;

    // Today and its weekday in league time, not on the phone's calendar.
    const today = leagueToday();
    const todayKey = leagueTodayKey();
    const lastPlayed = [...playedNights]
      .reverse()
      .find((night) => format(night, 'yyyy-MM-dd') <= todayKey);
    const nextNight = scheduledNights.find((night) => format(night, 'yyyy-MM-dd') > todayKey);
    // The newest night whose timeslots are posted, today or earlier.
    const latestPostedNight = [...timeslotNights]
      .reverse()
      .find((night) => format(night, 'yyyy-MM-dd') <= todayKey);
    // On league night itself, upcoming matches matter more than last week's
    // results: if tonight is not entered yet, open on the next scheduled
    // night, and failing that on the most recently posted timeslot night.
    // Every other day, prefer the last played night so the morning after
    // league night still lands on results.
    const fallback =
      today.getDay() === 4
        ? (nextNight ?? latestPostedNight ?? lastPlayed)
        : (lastPlayed ?? nextNight ?? latestPostedNight);

    if (fallback) {
      scheduleLog('No matches on the default date; opening on', fallback);
      setSelectedDate(fallback, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot, guarded by hasAutoPickedDate
  }, [
    matchesLoading,
    timeslotDatesLoading,
    matchesError,
    timeslotDatesError,
    playedNights,
    scheduledNights,
    timeslotNights,
    linkedNight,
  ]);

  const {
    timeslots: nightSlots,
    groupedTimeslots,
    isLoading: timeslotsLoading,
  } = useMatchTimeslots(selectedDate);

  // The night the reader chose with the arrows or the calendar. Any other night
  // on screen is the page's own choice, and its tab is picked by that rule.
  const [handPickedNight, setHandPickedNight] = useState<string | null>(null);

  const { activeTab, handleTabChange } = useScheduleTabs({
    nightKey,
    ready: Boolean(matchesData),
    night,
    hasSlots: nightHasSlots,
    pickedByHand: handPickedNight === nightKey,
    linkedTab: linkedNight === nightKey ? linkedTab : null,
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

  // Mount the lazy form from its first opening on, so it can animate closed.
  const formWasOpened = isFormOpen || shouldLoadTeams;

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
  // that the night was chosen, so the auto-pick above leaves it alone.
  const handleDateSelect = (date: Date) => {
    scheduleLog('Date selection changed:', date);
    hasAutoPickedDate.current = true;
    const key = format(date, 'yyyy-MM-dd');
    setHandPickedNight(key);
    // Another night starts from its own first time group, so the kept one goes.
    if (key !== nightKey) setSlot(null);
    setSelectedDate(date);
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

  // Only wait for matches - teams are lazy loaded for form
  const isLoading = matchesLoading;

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
          nights={sortedNights}
          nightsLoading={matchesLoading || timeslotDatesLoading}
          seasonStart={activeSeason?.start_date}
          updatedAt={matchesUpdatedAt}
          isRefreshing={matchesFetching}
          onRefresh={() => {
            refetchMatches();
          }}
          refreshFailed={matchesError}
        />

        <YourNight
          nightKey={nightKey}
          matches={matchesData}
          matchesLoading={matchesLoading}
          slots={nightSlots}
          slotsLoading={timeslotsLoading}
        />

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
            filteredMatches={filteredMatches}
            selectedDate={selectedDate}
            night={night}
            showAllNights={isMyTeamOn || searchTerm.trim() !== ''}
            groupedTimeslots={visibleTimeslots}
            hasAnyTimeslots={nightHasSlots || Object.keys(groupedTimeslots).length > 0}
            hasFilters={isMyTeamOn || selectedDivision !== null}
            onClear={clearFilters}
            searchTerm={searchTerm}
            timeslotsLoading={timeslotsLoading}
            lastPlayedDate={lastPlayedDate}
            nextScheduledDate={nextScheduledDate}
            onDateSelect={handleDateSelect}
            onEditMatch={(match) => handleOpenForm(match)}
            onDeleteMatch={(matchId) => setDeleteMatchId(matchId)}
            openSlot={openSlot}
            onSlotToggle={handleSlotToggle}
          />
        )}
      </div>

      {formWasOpened && (
        <DeferredForm
          loader={matchForm}
          name="match form"
          open={isFormOpen}
          onDismiss={() => setIsFormOpen(false)}
        >
          {(MatchFormDialog) => (
            <MatchFormDialog
              isOpen={isFormOpen}
              onClose={() => setIsFormOpen(false)}
              match={editingMatch}
              teams={teams || []}
              onSubmit={editingMatch ? handleUpdateMatchAdapter : handleCreateMatchAdapter}
              isLoadingTeams={teamsLoading}
              isUpdating={isUpdating}
              isCreating={isCreating}
            />
          )}
        </DeferredForm>
      )}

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
