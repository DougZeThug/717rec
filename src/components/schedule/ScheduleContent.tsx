import { format, isSameDay, parseISO } from 'date-fns';
import { CalendarDays, CheckCircle, Search, Trophy, X } from 'lucide-react';
import React, { useCallback, useMemo, useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLiveScoredMatchIds } from '@/hooks/live-scoring/useLiveScoredMatchIds';
import { useIsMobile } from '@/hooks/useMobile';
import { Match, Team, TeamTimeslot } from '@/types';
import { formatDatelineDate } from '@/utils/dateline';
import { leagueDayDate, leagueNightKey, leagueToday, leagueTodayKey } from '@/utils/leagueNight';
import { isMatchCompleted } from '@/utils/matchStatus';

import DateMatchGroup from './DateMatchGroup';
import { FilteredOutEmptyState } from './FilteredOutEmptyState';
import SwipeableDateGroups from './SwipeableDateGroups';
import TimeslotGrouping from './TimeslotGrouping';

interface ScheduleContentProps {
  activeTab: string;
  setActiveTab: (value: string) => void;
  filteredMatches: Match[];
  teams: Team[];
  selectedDate: Date;
  groupedTimeslots: Record<string, TeamTimeslot[]>;
  timeslotsLoading: boolean;
  /** Whether the selected day has any match at all, played or not. */
  hasMatchesOnSelectedDate?: boolean;
  /** Most recent night that was played, for the "see last night's results" link. */
  lastPlayedDate?: Date | null;
  /** Next night with matches scheduled, if any. */
  nextScheduledDate?: Date | null;
  onDateSelect?: (date: Date) => void;
  onEditMatch?: (match: Match) => void;
  onDeleteMatch?: (matchId: string) => void;
  /** True when a division or "my team" chip is narrowing the list. */
  hasFilters?: boolean;
  onClearFilters?: () => void;
  /**
   * Whether the night has any timeslot at all, before the chips are applied.
   * `groupedTimeslots` arrives already filtered, so it cannot answer "is
   * anything scheduled tonight?" — a chip that empties the list would otherwise
   * read as an empty league night.
   */
  hasAnyTimeslots?: boolean;
  /** What is typed in the search box. Only the Upcoming and Completed lists use it. */
  searchTerm?: string;
  onClearSearch?: () => void;
  /**
   * Whether the season has any match on the Upcoming / Completed tab, before
   * chips and search. An empty tab only offers a way to the other tab when
   * that tab has something to show.
   */
  hasUpcomingMatches?: boolean;
  hasCompletedMatches?: boolean;
  /**
   * The time group the reader opened last on the selected night, from the
   * address. It opens again on Back. Only the selected night uses it: the
   * labels repeat every week.
   */
  openSlot?: string | null;
  onSlotToggle?: (timeSlot: string, open: boolean) => void;
}

// How much of a typed search the empty state repeats back. A long word with no
// spaces would otherwise run past the edge of a phone.
const MAX_ECHOED_SEARCH = 30;

interface ScheduleTabProps {
  value: string;
  label: string;
  className: string;
}

// One tab button: its label only
const ScheduleTab: React.FC<ScheduleTabProps> = ({ value, label, className }) => (
  <TabsTrigger value={value} className={className}>
    <div className="flex items-center justify-center">
      <span className="text-sm md:text-base md:whitespace-nowrap">{label}</span>
    </div>
  </TabsTrigger>
);

// The sticky tab strip. Its TabsList reads the Tabs context from ScheduleContent.
const ScheduleTabsBar: React.FC = () => (
  <div className="paper-tabbar sticky top-0 z-10 bg-background/95 backdrop-blur-sm supports-backdrop-filter:bg-background/60 pb-2 -mx-1 px-1">
    <TabsList className="w-full md:min-w-[340px] font-inter bg-secondary">
      <ScheduleTab
        value="timeslots"
        label="Timeslots"
        className="flex-1 md:grow-0 data-[state=active]:bg-card data-[state=active]:border-b-2 data-[state=active]:border-amber-600 dark:data-[state=active]:border-amber-400 px-2 md:px-6 min-h-[44px] transition"
      />
      <ScheduleTab
        value="upcoming"
        label="Upcoming"
        className="flex-1 md:grow-0 data-[state=active]:bg-card data-[state=active]:border-b-2 data-[state=active]:border-primary px-2 md:px-6 min-h-[44px] transition"
      />
      <ScheduleTab
        value="completed"
        label="Completed"
        className="flex-1 md:grow-0 data-[state=active]:bg-card data-[state=active]:border-b-2 data-[state=active]:border-emerald-600 dark:data-[state=active]:border-emerald-400 px-2 md:px-6 min-h-[44px] transition"
      />
    </TabsList>
  </div>
);

const ScheduleContent: React.FC<ScheduleContentProps> = ({
  activeTab,
  setActiveTab,
  filteredMatches,
  teams: _teams,
  selectedDate,
  groupedTimeslots,
  timeslotsLoading,
  hasMatchesOnSelectedDate = false,
  lastPlayedDate,
  nextScheduledDate,
  onDateSelect,
  onEditMatch,
  onDeleteMatch,
  hasFilters = false,
  onClearFilters,
  hasAnyTimeslots,
  searchTerm = '',
  onClearSearch,
  hasUpcomingMatches = false,
  hasCompletedMatches = false,
  openSlot = null,
  onSlotToggle,
}) => {
  const isMobile = useIsMobile();
  // The night each phone carousel shows, as a day key ('yyyy-MM-dd'), not a
  // position: a refetch that adds or removes an earlier night must not move the
  // reader onto another night. null until the tab first opens.
  const [shownNight, setShownNight] = useState<{
    upcoming: string | null;
    completed: string | null;
  }>({ upcoming: null, completed: null });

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

  // Group matches by date
  const groupedMatches = useMemo(() => {
    const isCompletedTab = activeTab === 'completed';

    // Filter matches by completion status. Compare the derived state, not the
    // raw column: `iscompleted` is nullable, and a strict compare against a
    // boolean used to drop null rows out of both tabs (UX audit X-13 / L1).
    const matchesForTab = filteredMatches.filter(
      (match) => isMatchCompleted(match) === isCompletedTab
    );

    // Group by league night: the match's date in league time (America/New_York),
    // whatever zone the phone is in. A 9 PM Thursday game is stored as Friday
    // UTC and is Friday morning in Tokyo, but it is still Thursday's night.
    // The group's Date is local midnight on that day, like the date strip's.
    const groups = matchesForTab.reduce(
      (acc, match) => {
        const dateStr = leagueNightKey(match.date);
        if (!dateStr) return acc;

        if (!acc[dateStr]) {
          acc[dateStr] = {
            date: leagueDayDate(dateStr),
            matches: [],
          };
        }

        acc[dateStr].matches.push(match);
        return acc;
      },
      {} as Record<string, { date: Date; matches: Match[] }>
    );

    // Sort dates (ascending for upcoming, descending for completed)
    return Object.values(groups).sort((a, b) => {
      if (isCompletedTab) {
        return b.date.getTime() - a.date.getTime(); // Newest first for completed
      }
      return a.date.getTime() - b.date.getTime(); // Oldest first for upcoming
    });
  }, [filteredMatches, activeTab]);

  // The night picked on the date strip, when this tab has matches that night.
  // On a phone the carousel opens on it (Doug, 2026-11-09). -1 when it has none.
  const selectedGroupIndex = groupedMatches.findIndex((g) => isSameDay(g.date, selectedDate));

  // Smart default for the mobile upcoming carousel: the picked night, else
  // today's group (or the next future one), not stale past unscored matches.
  const upcomingDefaultIndex = useMemo(() => {
    if (activeTab !== 'upcoming' || groupedMatches.length === 0) return 0;
    if (selectedGroupIndex !== -1) return selectedGroupIndex;
    // Today in league time, as the same local-midnight carrier the groups use.
    const today = leagueToday();
    const idx = groupedMatches.findIndex((g) => g.date.getTime() >= today.getTime());
    return idx === -1 ? groupedMatches.length - 1 : idx;
  }, [activeTab, groupedMatches, selectedGroupIndex]);

  // Completed is newest first, so its default is the first group.
  const completedDefaultIndex = selectedGroupIndex === -1 ? 0 : selectedGroupIndex;

  // The day key of each night in the list, in list order.
  const nightKeys = useMemo(
    () => groupedMatches.map((g) => format(g.date, 'yyyy-MM-dd')),
    [groupedMatches]
  );

  // Move the phone carousel when a night is picked or the tab changes, and only
  // then: a refetch builds a new list but must not pull the reader back off a
  // night they swiped to (the night is stored, and found again below). It is
  // keyed on the Date object, not the day: a refetch keeps the same object
  // (useScheduleUrlState), while a tap on a strip chip makes a new one, so
  // tapping the night already picked after a swipe brings the carousel back
  // to it. This runs during render, not in an effect after
  // the draw, so the night's cards are already on the page when the
  // linked-match scroll (useScrollToLinkedMatch) looks for its card.
  const [carouselShownFor, setCarouselShownFor] = useState<{ tab: string; date: Date } | null>(
    null
  );
  if (
    !carouselShownFor ||
    carouselShownFor.tab !== activeTab ||
    carouselShownFor.date !== selectedDate
  ) {
    setCarouselShownFor({ tab: activeTab, date: selectedDate });
    if (activeTab === 'upcoming') {
      setShownNight((prev) => ({ ...prev, upcoming: nightKeys[upcomingDefaultIndex] ?? null }));
    }
    if (activeTab === 'completed') {
      setShownNight((prev) => ({ ...prev, completed: nightKeys[completedDefaultIndex] ?? null }));
    }
  }

  // Where the stored night sits in the list as it is now. When a filter or a
  // refetch took that night away, the nearest night by date (the first of two
  // equally near ones in list order).
  const carouselTab = activeTab === 'completed' ? 'completed' : 'upcoming';
  const carouselIndex = (() => {
    const key = shownNight[carouselTab];
    if (key === null || nightKeys.length === 0) {
      return carouselTab === 'upcoming' ? upcomingDefaultIndex : completedDefaultIndex;
    }
    const exact = nightKeys.indexOf(key);
    if (exact !== -1) return exact;
    const target = parseISO(key).getTime();
    const distance = (nightKey: string) => Math.abs(parseISO(nightKey).getTime() - target);
    return nightKeys.reduce(
      (nearest, nightKey, index) =>
        distance(nightKey) < distance(nightKeys[nearest]) ? index : nearest,
      0
    );
  })();

  // A swipe or a pager tap stores the night it lands on.
  const handleCarouselIndexChange = useCallback(
    (index: number) => {
      setShownNight((prev) => ({ ...prev, [carouselTab]: nightKeys[index] ?? null }));
    },
    [nightKeys, carouselTab]
  );

  // For empty state
  const isEmptyState = groupedMatches.length === 0;

  // A date with neither timeslots nor matches used to render a bare "No
  // timeslots scheduled for this date." card, which is every visit between
  // league nights. Offer a way out instead. See UX audit SC-01.
  // hasMatchesOnSelectedDate comes from the page's all-status set of match
  // dates. It must not be derived from filteredMatches, which holds only
  // completed matches while the Timeslots tab is open, so an upcoming match on
  // the selected day would look like nothing at all.
  const hasTimeslots = Object.keys(groupedTimeslots).length > 0;
  const nightHasTimeslots = hasAnyTimeslots ?? hasTimeslots;
  const showNothingScheduled = !timeslotsLoading && !nightHasTimeslots && !hasMatchesOnSelectedDate;
  // Scheduled, but not in the division or team asked for. Saying "nothing
  // scheduled" here would blame the league for the reader's own chip.
  const showFilteredOutTimeslots =
    !timeslotsLoading && !showNothingScheduled && !hasTimeslots && hasFilters;

  const nothingScheduledActions = [
    lastPlayedDate && {
      label: `See results from ${formatDatelineDate(lastPlayedDate)}`,
      onClick: () => {
        onDateSelect?.(lastPlayedDate);
        setActiveTab('completed');
      },
      variant: 'default' as const,
      icon: CheckCircle,
    },
    nextScheduledDate && {
      label: `Go to ${formatDatelineDate(nextScheduledDate)}`,
      onClick: () => {
        onDateSelect?.(nextScheduledDate);
        setActiveTab('timeslots');
      },
      variant: 'outline' as const,
      icon: CalendarDays,
    },
  ].filter(Boolean) as {
    label: string;
    onClick: () => void;
    variant: 'default' | 'outline';
    icon: typeof CheckCircle;
  }[];

  const filteredOutState = <FilteredOutEmptyState onClearFilters={onClearFilters} />;

  const matchGroupsContent = (() => {
    if (isEmptyState) {
      // The list is empty because of a chip, not because the league has nothing
      // on. Saying "check back soon" here would be a claim about the season
      // that the page cannot make.
      if (hasFilters) return filteredOutState;
      // Only a search is narrowing the list. The ordinary messages below would
      // blame the league ("check back soon") or the calendar ("will appear after
      // they have been played") for what the search did. Spaces alone are not a
      // search. Timeslots has its own empty state and ignores the search.
      const typed = searchTerm.trim();
      if (typed) {
        const echoed =
          typed.length > MAX_ECHOED_SEARCH ? `${typed.slice(0, MAX_ECHOED_SEARCH)}…` : typed;
        return (
          <EmptyState
            icon={Search}
            title="No matches"
            description={`Nothing matches "${echoed}". Check the spelling or clear the search.`}
            actions={
              onClearSearch
                ? [
                    {
                      label: 'Clear search',
                      onClick: onClearSearch,
                      variant: 'default',
                      icon: X,
                    },
                  ]
                : []
            }
          />
        );
      }
      // Each empty tab offers the other tab (button and words) only when that
      // tab has matches, so it never points to a second empty list.
      if (activeTab === 'upcoming') {
        return (
          <EmptyState
            icon={CalendarDays}
            title="No upcoming matches"
            description={
              hasCompletedMatches
                ? 'Check back soon for new match schedules, or view completed matches to see recent results.'
                : 'Check back soon for new match schedules.'
            }
            actions={
              hasCompletedMatches
                ? [
                    {
                      label: 'View Completed',
                      onClick: () => setActiveTab('completed'),
                      variant: 'default',
                      icon: CheckCircle,
                    },
                  ]
                : []
            }
          />
        );
      }
      return (
        <EmptyState
          icon={Trophy}
          title="No completed matches"
          description={
            hasUpcomingMatches
              ? 'Matches will appear here after they have been played. Check the upcoming schedule to see what is next.'
              : 'Matches will appear here after they have been played.'
          }
          actions={
            hasUpcomingMatches
              ? [
                  {
                    label: 'View Upcoming',
                    onClick: () => setActiveTab('upcoming'),
                    variant: 'default',
                    icon: CalendarDays,
                  },
                ]
              : []
          }
        />
      );
    }

    if (isMobile) {
      return (
        <SwipeableDateGroups
          groupedMatches={groupedMatches}
          selectedDate={selectedDate}
          onEditMatch={onEditMatch}
          onDeleteMatch={onDeleteMatch}
          activeIndex={carouselIndex}
          onIndexChange={handleCarouselIndexChange}
          liveScoredMatchIds={liveScoredIds}
          openSlot={openSlot}
          onSlotToggle={onSlotToggle}
        />
      );
    }

    return (
      <div className="space-y-4">
        {groupedMatches.map((group, index) => (
          <DateMatchGroup
            key={format(group.date, 'yyyy-MM-dd')}
            date={group.date}
            matches={group.matches}
            isCurrentDay={
              format(group.date, 'yyyy-MM-dd') === leagueTodayKey() ||
              isSameDay(group.date, selectedDate)
            }
            isFirstGroup={index === 0}
            onEditMatch={onEditMatch}
            onDeleteMatch={onDeleteMatch}
            liveScoredMatchIds={liveScoredIds}
            openSlot={isSameDay(group.date, selectedDate) ? openSlot : null}
            onSlotToggle={isSameDay(group.date, selectedDate) ? onSlotToggle : undefined}
          />
        ))}
      </div>
    );
  })();

  return (
    <div>
      <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
        <ScheduleTabsBar />

        {/* The tab panel takes keyboard focus, and the browser scrolls it to the very
            top. That put the pager row under the 60px sticky bar. scroll-mt-16 leaves
            room for the bar, as the pager buttons do in SwipeableDateGroups. */}
        <TabsContent value="timeslots" className="mt-3 scroll-mt-16">
          {showNothingScheduled ? (
            <EmptyState
              icon={CalendarDays}
              title={`Nothing scheduled for ${formatDatelineDate(selectedDate)}`}
              description={
                nextScheduledDate
                  ? `The next league night is ${formatDatelineDate(nextScheduledDate)}.`
                  : 'No more league nights are on the schedule yet.'
              }
              actions={nothingScheduledActions}
            />
          ) : showFilteredOutTimeslots ? (
            filteredOutState
          ) : (
            // Keyed on the night: another night starts from its own first
            // slot, as before. Within one night a refetch or a chip keeps the
            // reader's open slots (useTimeslotGrouping).
            <TimeslotGrouping
              key={format(selectedDate, 'yyyy-MM-dd')}
              groupedTimeslots={groupedTimeslots}
              isLoading={timeslotsLoading}
              openSlot={openSlot}
              onSlotToggle={onSlotToggle}
            />
          )}
        </TabsContent>

        <TabsContent value="upcoming" className="mt-3 scroll-mt-16">
          {matchGroupsContent}
        </TabsContent>

        <TabsContent value="completed" className="mt-3 scroll-mt-16">
          {matchGroupsContent}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ScheduleContent;
