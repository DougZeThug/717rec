import { format } from 'date-fns';
import { CalendarDays, CheckCircle, Search, X } from 'lucide-react';
import React, { useMemo, useRef } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorDisplay } from '@/components/ui/error-display';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useLiveProgress } from '@/hooks/live-scoring/useLiveProgress';
import { useLiveScoredMatchIds } from '@/hooks/live-scoring/useLiveScoredMatchIds';
import { useOverdueClock } from '@/hooks/useOverdueClock';
import { Match, TeamTimeslot } from '@/types';
import { formatDatelineDate } from '@/utils/dateline';
import { leagueDayDate, leagueNightKey, leagueTodayKey } from '@/utils/leagueNight';
import { isMatchCompleted, isMatchOpenForScoring } from '@/utils/matchStatus';
import { isMatchOverdue } from '@/utils/myMatchNight';
import { type NightCounts, shortNight } from '@/utils/schedule/leagueNights';
import { searchKey } from '@/utils/schedule/matchFilters';
import type { NightOutlook } from '@/utils/schedule/nightOutlook';

import DateMatchGroup from './DateMatchGroup';
import { FilteredOutEmptyState, NoTeamFound } from './FilteredOutEmptyState';
import { PastSeasonNight } from './PastSeasonNight';
import { echoSearch } from './searchEcho';
import TimeslotGrouping from './TimeslotGrouping';
import TimeSlotList from './TimeSlotList';

interface ScheduleContentProps {
  activeTab: string;
  setActiveTab: (value: string) => void;
  /** The tab row (ScheduleToolbar), drawn inside this Tabs context. */
  toolbar: React.ReactNode;
  /** The line about the playoffs or the time between seasons (SeasonNotice), under the tabs. */
  notice?: React.ReactNode;
  /** In place of "Nothing scheduled" on the first day of the next season (LastLeagueNight). */
  opener?: React.ReactNode;
  /** The season's matches for this tab, after the search and the chips. */
  filteredMatches: Match[];
  selectedDate: Date;
  /** What the selected night holds, before the search and the chips. */
  night: NightCounts;
  /** What it means when that night has no match row. */
  outlook: NightOutlook;
  /** The page knows every night of the league, so it may say that no more are planned. */
  knowsAllNights: boolean;
  /** Search text or My team is on: list every matching night, not only this one. */
  showAllNights?: boolean;
  groupedTimeslots: Record<string, TeamTimeslot[]>;
  timeslotsLoading: boolean;
  /** The night's timeslots could not be read, so nothing may say there are none. */
  timeslotsFailed?: boolean;
  onRetryTimeslots?: () => void;
  /**
   * Whether the night has any timeslot at all, before the chips are applied.
   * `groupedTimeslots` arrives already filtered, so it cannot answer "is
   * anything scheduled tonight?" — a chip that empties the list would otherwise
   * read as an empty league night.
   */
  hasAnyTimeslots: boolean;
  /** Most recent night that was played, for the "see last night's results" link. */
  lastPlayedDate?: Date | null;
  /** Next night still to play, if any. It may have only posted timeslots so far. */
  nextScheduledDate?: Date | null;
  onDateSelect: (date: Date) => void;
  /** Opens a night from below the list: the focus and the view go to its date too. */
  onOpenNight: (date: Date) => void;
  onEditMatch?: (match: Match) => void;
  onDeleteMatch?: (matchId: string) => void;
  /** True when a division or "my team" chip is narrowing the list. */
  hasFilters?: boolean;
  /** What is typed in the search box. The lists arrive already narrowed to it. */
  searchTerm?: string;
  /** Clears the search and the chips. */
  onClear: () => void;
  /**
   * The time group the reader opened last on the selected night, from the
   * address. It opens again on Back. Only the selected night uses it: the
   * labels repeat every week.
   */
  openSlot?: string | null;
  onSlotToggle?: (timeSlot: string, open: boolean) => void;
}

/**
 * The matches by league night: the match's date in league time
 * (America/New_York), whatever zone the phone is in. A 9 PM Thursday game is
 * stored as Friday UTC and is Friday morning in Tokyo, but it is still
 * Thursday's night. Oldest night first.
 */
const groupByNight = (matches: Match[]): [string, Match[]][] => {
  const nights = new Map<string, Match[]>();
  for (const match of matches) {
    const key = leagueNightKey(match.date);
    if (key) nights.set(key, [...(nights.get(key) ?? []), match]);
  }
  return [...nights].sort(([a], [b]) => a.localeCompare(b));
};

/** Upcoming and Completed of a night that has timeslots and no match row. */
const slotsOnlyText = (outlook: NightOutlook, day: string) => {
  if (outlook === 'toCome') {
    return {
      title: `Match-ups for ${day} are not posted yet`,
      description: 'The start time of each team is on Timeslots.',
    };
  }
  if (outlook === 'slotsOnly') {
    return { title: `No matches on ${day}`, description: 'This night has timeslots only.' };
  }
  if (outlook === 'bracket') {
    return {
      title: `No league matches on ${day}`,
      description: 'Playoff match-ups are on the Playoffs page.',
    };
  }
  // `notHere` and `unknown`.
  return {
    title: `No results here for ${day}`,
    description: 'Past seasons and playoffs are not on this page.',
  };
};

interface OtherScoresProps {
  nights: [string, Match[]][];
  onOpenNight: (date: Date) => void;
}

/**
 * The one way back to old matches that nobody scored: the list shows one night,
 * so without this line they would be behind many arrow taps.
 */
const OtherScores: React.FC<OtherScoresProps> = ({ nights, onOpenNight }) => {
  const count = nights.reduce((sum, [, matches]) => sum + matches.length, 0);
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={() => onOpenNight(leagueDayDate(nights[0][0]))}
      className="mt-2 flex min-h-11 w-full items-center justify-between gap-3 px-1 text-left text-sm text-muted-foreground underline underline-offset-4"
    >
      {count === 1
        ? '1 other match still needs a score'
        : `${count} other matches still need a score`}
      <span aria-hidden="true">→</span>
    </button>
  );
};

const ScheduleContent: React.FC<ScheduleContentProps> = ({
  activeTab,
  setActiveTab,
  toolbar,
  notice,
  opener,
  filteredMatches,
  selectedDate,
  night,
  outlook,
  knowsAllNights,
  showAllNights = false,
  groupedTimeslots,
  timeslotsLoading,
  timeslotsFailed = false,
  onRetryTimeslots,
  hasAnyTimeslots,
  lastPlayedDate,
  nextScheduledDate,
  onDateSelect,
  onOpenNight,
  onEditMatch,
  onDeleteMatch,
  hasFilters = false,
  searchTerm = '',
  onClear,
  openSlot = null,
  onSlotToggle,
}) => {
  const nightKey = format(selectedDate, 'yyyy-MM-dd');
  const isCompletedTab = activeTab === 'completed';
  const nightHasMatches = night.completed + night.upcoming > 0;

  // The Clear button of an empty state goes away with it, which dropped the
  // focus to <body>. The tab panel stays, so the focus goes there. Not to the
  // search box: on a phone that opens the keyboard.
  const panelRef = useRef<HTMLDivElement>(null);
  const clearFromEmptyState = () => {
    onClear();
    panelRef.current?.focus({ preventScroll: true });
  };

  // Ids of completed matches that were actually live-scored (have games rows).
  // Used to hide the "View match recap" CTA for traditionally-scored matches.
  const completedMatchIds = useMemo(() => {
    // One pass, not a filter followed by a map.
    const ids: string[] = [];
    for (const match of filteredMatches) {
      if (isMatchCompleted(match)) ids.push(match.id);
    }
    return ids;
  }, [filteredMatches]);
  const { liveScoredIds } = useLiveScoredMatchIds(completedMatchIds);

  // Compare the derived state, not the raw column: `iscompleted` is nullable,
  // and a strict compare against a boolean used to drop null rows out of both
  // tabs (UX audit X-13 / L1).
  const nights = useMemo(
    () =>
      groupByNight(filteredMatches.filter((match) => isMatchCompleted(match) === isCompletedTab)),
    [filteredMatches, isCompletedTab]
  );
  const nightMatches = nights.find(([key]) => key === nightKey)?.[1];

  const now = useOverdueClock(filteredMatches);
  // The open matches this page draws or counts: the shown nights and the overdue ones.
  const liveProgress = useLiveProgress(
    filteredMatches
      .filter(
        (match) =>
          isMatchOpenForScoring(match) &&
          (showAllNights || leagueNightKey(match.date) === nightKey || isMatchOverdue(match, now))
      )
      .map((match) => match.id)
  );
  const otherUnscored = nights
    .filter(([key]) => activeTab === 'upcoming' && !showAllNights && key !== nightKey)
    .map(([key, matches]): [string, Match[]] => [
      key,
      // Decided in live scoring: it waits for an admin, not for a score.
      matches.filter(
        (match) => isMatchOverdue(match, now) && !liveProgress.get(match.id)?.isDecided
      ),
    ])
    .filter(([, matches]) => matches.length > 0);

  const listProps = { onEditMatch, onDeleteMatch, liveScoredMatchIds: liveScoredIds, liveProgress };

  const viewTab = (tab: string, label: string) => ({
    label,
    onClick: () => setActiveTab(tab),
    variant: 'default' as const,
    icon: CalendarDays,
  });

  // A date with neither timeslots nor matches: offer a way out. See UX audit
  // SC-01.
  const noNextNight = knowsAllNights
    ? 'No more league nights are on the schedule yet.'
    : 'This night has no matches and no timeslots.';
  const nothingScheduled = () => (
    <EmptyState
      icon={CalendarDays}
      title={`Nothing scheduled for ${formatDatelineDate(selectedDate)}`}
      description={
        nextScheduledDate
          ? `The next league night is ${formatDatelineDate(nextScheduledDate)}.`
          : noNextNight
      }
      actions={[
        ...(lastPlayedDate
          ? [
              {
                label: `See results from ${formatDatelineDate(lastPlayedDate)}`,
                onClick: () => {
                  onDateSelect(lastPlayedDate);
                  setActiveTab('completed');
                },
                variant: 'default' as const,
                icon: CheckCircle,
              },
            ]
          : []),
        ...(nextScheduledDate
          ? [
              {
                label: `Go to ${formatDatelineDate(nextScheduledDate)}`,
                onClick: () => {
                  onDateSelect(nextScheduledDate);
                  setActiveTab('timeslots');
                },
                variant: 'outline' as const,
                icon: CalendarDays,
              },
            ]
          : []),
      ]}
    />
  );

  const timeslots = () => {
    if (timeslotsFailed) {
      return (
        <ErrorDisplay
          variant="card"
          context="Loading timeslots"
          error="We couldn't load the timeslots for this night."
          onRetry={onRetryTimeslots}
        />
      );
    }
    if (!timeslotsLoading && !hasAnyTimeslots && !nightHasMatches) {
      return opener || nothingScheduled();
    }
    // Scheduled, but not in the division or team asked for. Saying "nothing
    // scheduled" here would blame the league for the reader's own choice.
    const search = searchKey(searchTerm);
    const isEmptied = !timeslotsLoading && Object.keys(groupedTimeslots).length === 0;
    if (isEmptied && search && hasAnyTimeslots) {
      return (
        <NoTeamFound
          search={echoSearch(searchTerm)}
          day={shortNight(selectedDate)}
          hasFilters={hasFilters}
          onClear={clearFromEmptyState}
        />
      );
    }
    if (isEmptied && hasFilters)
      return <FilteredOutEmptyState onClearFilters={clearFromEmptyState} />;
    // Keyed on the night: another night starts from its own first slot, as
    // before. Within one night a refetch or a chip keeps the reader's open
    // slots, and another search text opens every slot (useTimeslotGrouping).
    return (
      <TimeslotGrouping
        key={nightKey}
        groupedTimeslots={groupedTimeslots}
        isLoading={timeslotsLoading}
        matchupsToCome={outlook === 'toCome' && !nightHasMatches}
        openSlot={openSlot}
        search={search}
        onSlotToggle={onSlotToggle}
      />
    );
  };

  // The night has nothing on this tab. Say which night, and offer another tab
  // only when that tab has something for the same night.
  const emptyNight = () => {
    const day = shortNight(selectedDate);
    if (nightHasMatches) {
      return isCompletedTab ? (
        <EmptyState
          icon={CalendarDays}
          title={`No results yet for ${day}`}
          description="Matches show here after they are played."
          actions={[viewTab('upcoming', 'View Upcoming')]}
        />
      ) : (
        <EmptyState
          icon={CheckCircle}
          title={`No matches left to play on ${day}`}
          description="Every match of this night has a result."
          actions={[viewTab('completed', 'View Completed')]}
        />
      );
    }
    // Not known yet, or not readable: the Timeslots view says which.
    if (timeslotsFailed || (timeslotsLoading && !hasAnyTimeslots)) return timeslots();
    if (!hasAnyTimeslots) return opener || nothingScheduled();
    if (outlook === 'notHere') {
      return (
        <PastSeasonNight
          nightKey={nightKey}
          {...slotsOnlyText(outlook, day)}
          onViewTimeslots={() => setActiveTab('timeslots')}
        />
      );
    }
    return (
      <EmptyState
        icon={CalendarDays}
        {...slotsOnlyText(outlook, day)}
        actions={[viewTab('timeslots', 'View Timeslots')]}
      />
    );
  };

  // The search or a chip emptied the list, not the league. The night's own
  // message would blame the league for it (UX audit SC-02).
  const emptyList = () => {
    // The night belongs to a past season, so its results left this page. The
    // search did not empty it: keep the way to the recap, not a spelling tip.
    if (showAllNights && outlook === 'notHere' && hasAnyTimeslots && !nightHasMatches) {
      return emptyNight();
    }
    const tabHasMatches = (isCompletedTab ? night.completed : night.upcoming) > 0;
    if (hasFilters && (showAllNights || tabHasMatches)) {
      return <FilteredOutEmptyState onClearFilters={clearFromEmptyState} />;
    }
    if (!showAllNights) return emptyNight();
    return (
      <EmptyState
        icon={Search}
        title="No matches"
        description={`Nothing matches "${echoSearch(searchTerm)}". Check the spelling or clear the search.`}
        actions={[
          { label: 'Clear search', onClick: clearFromEmptyState, variant: 'default', icon: X },
        ]}
      />
    );
  };

  const matchList = () => {
    if (showAllNights && nights.length > 0) {
      // Oldest first for Upcoming, newest first for Completed.
      const ordered = isCompletedTab ? [...nights].reverse() : nights;
      return (
        <div className="space-y-4">
          {ordered.map(([key, matches], index) => (
            <DateMatchGroup
              key={key}
              date={leagueDayDate(key)}
              matches={matches}
              isCurrentDay={key === leagueTodayKey() || key === nightKey}
              isFirstGroup={index === 0}
              openSlot={key === nightKey ? openSlot : null}
              onSlotToggle={key === nightKey ? onSlotToggle : undefined}
              {...listProps}
            />
          ))}
        </div>
      );
    }
    if (showAllNights || !nightMatches) return emptyList();
    // Keyed on the night: another night starts from its own first group.
    return (
      <TimeSlotList
        key={nightKey}
        matches={nightMatches}
        openSlot={openSlot}
        onSlotToggle={onSlotToggle}
        {...listProps}
      />
    );
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
      {toolbar}
      {notice}
      {/* The tab panel takes keyboard focus, and the browser scrolls it to the very
          top, under the 60px sticky bar. scroll-mt-16 leaves room for the bar. */}
      <TabsContent ref={panelRef} key={activeTab} value={activeTab} className="mt-0 scroll-mt-16">
        {activeTab === 'timeslots' ? timeslots() : matchList()}
        <OtherScores nights={otherUnscored} onOpenNight={onOpenNight} />
      </TabsContent>
    </Tabs>
  );
};

export default ScheduleContent;
