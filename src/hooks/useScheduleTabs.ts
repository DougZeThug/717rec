import { useLayoutEffect, useRef, useState } from 'react';

import { leagueTodayKey } from '@/utils/leagueNight';
import type { NightCounts } from '@/utils/schedule/leagueNights';

const SCHEDULE_TAB_KEY = 'scheduleActiveTab';

interface UseScheduleTabsOptions {
  /** Changes when the reader opens the page anew while it is on screen: pick again. */
  visit: string;
  /** The night on screen, 'yyyy-MM-dd'. */
  nightKey: string;
  /** False until the matches have loaded: no tab is picked before that. */
  ready: boolean;
  /** What that night holds. Memoised by the page. */
  night: NightCounts;
  /** The night has posted timeslots. */
  hasSlots: boolean;
  /** The list of posted nights is still loading, so a false `hasSlots` is not an answer yet. */
  slotsLoading: boolean;
  /** That list could not be read, so a false `hasSlots` says nothing at all. */
  slotsFailed?: boolean;
  /** The reader chose this night (arrows, calendar), not the page. */
  pickedByHand: boolean;
  /** The tab of the match a shared link names, while its night is on screen. */
  linkedTab: 'upcoming' | 'completed' | null;
  /**
   * The reader is coming Back (or Forward, or reloading) to this entry. The
   * first pick then keeps the tab they left, from session storage, instead of
   * choosing one for the night again.
   */
  isReturning?: boolean;
}

interface UseScheduleTabsResult {
  activeTab: string;
  handleTabChange: (tabId: string) => void;
}

/**
 * The tab for a night the page chose, from what that night holds. On a past
 * night results come first. From today on, a match still to play does.
 */
const tabForNight = (nightKey: string, { completed, upcoming, open }: NightCounts): string => {
  if (open > 0 && nightKey >= leagueTodayKey()) return 'upcoming';
  if (completed > 0) return 'completed';
  return upcoming > 0 ? 'upcoming' : 'timeslots';
};

/**
 * Manages the active tab state for the Schedule page.
 *
 * - Persists the selected tab across navigation via sessionStorage.
 * - Picks a tab once per night of a visit, when the matches are there. Data that changes
 *   while the reader stays on a night never moves the tab.
 * - A night the page opened on: the linked match's tab, else tabForNight. The
 *   page may move off its first guess after the first pick; that night is still
 *   the page's own choice.
 * - A night the reader picked: keep the tab they are on while it has something
 *   for that night, else tabForNight. On Timeslots that waits for the list of
 *   posted nights, and stays when that list cannot be read. A tab they tap
 *   during the wait stays.
 * - Back keeps the tab the reader left. Picking a tab for the night again
 *   swapped a Timeslots reader onto Upcoming, and with it went the open time
 *   group and the place in the list. First pick only.
 */
export const useScheduleTabs = ({
  visit,
  nightKey,
  ready,
  night,
  hasSlots,
  slotsLoading,
  slotsFailed = false,
  pickedByHand,
  linkedTab,
  isReturning = false,
}: UseScheduleTabsOptions): UseScheduleTabsResult => {
  const [activeTab, setActiveTab] = useState<string>(
    () => sessionStorage.getItem(SCHEDULE_TAB_KEY) || 'timeslots'
  );
  // Read once, at mount: only a tab this tab of the browser stored can be kept.
  const [keepStoredTab] = useState(
    () => isReturning && sessionStorage.getItem(SCHEDULE_TAB_KEY) !== null
  );
  // The visit and night a tab was last picked for. It guards the effect below,
  // so the effect runs its pick once per night and can never loop.
  const pickedFor = useRef<string | null>(null);

  const thisNight = `${visit} ${nightKey}`;
  const waitsForSlots = ready && pickedByHand && slotsLoading && activeTab === 'timeslots';

  const showTab = (tabId: string) => {
    setActiveTab(tabId);
    sessionStorage.setItem(SCHEDULE_TAB_KEY, tabId);
  };

  const handleTabChange = (tabId: string) => {
    // The reader's own answer, so the pick that waits is not made any more.
    if (waitsForSlots) pickedFor.current = thisNight;
    showTab(tabId);
  };

  // A layout effect, so the wrong tab is never painted first.
  useLayoutEffect(() => {
    if (!ready || waitsForSlots || pickedFor.current === thisNight) return;
    const isFirstPick = pickedFor.current === null;
    pickedFor.current = thisNight;

    if (pickedByHand) {
      const tabHasSomething =
        (activeTab === 'timeslots' && (hasSlots || slotsFailed)) ||
        (activeTab === 'upcoming' && night.upcoming > 0) ||
        (activeTab === 'completed' && night.completed > 0);
      if (tabHasSomething) return;
    } else if (isFirstPick && keepStoredTab) {
      return;
    }

    showTab((!pickedByHand && linkedTab) || tabForNight(nightKey, night));
  }, [
    thisNight,
    nightKey,
    ready,
    waitsForSlots,
    night,
    hasSlots,
    slotsFailed,
    pickedByHand,
    linkedTab,
    keepStoredTab,
    activeTab,
  ]);

  return { activeTab, handleTabChange };
};
