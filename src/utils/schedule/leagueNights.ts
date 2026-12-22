import type { Match } from '@/types';
import { formatLocalDatelineDay } from '@/utils/dateline';
import { leagueNightKey, leagueTodayKey } from '@/utils/leagueNight';
import { isMatchCompleted, isMatchOpenForScoring } from '@/utils/matchStatus';

/*
 * The Schedule's league nights. A night is a league day (America/New_York) as a
 * 'yyyy-MM-dd' key; `nights` is every night the page knows about (matches or
 * posted timeslots), oldest first.
 */

/** What the night band says over the date. */
export const leagueNightLabel = (
  night: string,
  nights: string[],
  today: string = leagueTodayKey()
): string => {
  const isKnown = nights.includes(night);
  if (night === today) return isKnown ? 'Tonight' : 'Today';
  if (!isKnown) return 'No league night';
  if (night === nights.find((key) => key > today)) return 'Next league night';
  if (night === nights.filter((key) => key < today).at(-1)) return 'Last league night';
  return 'League night';
};

/** The known nights just before and after `night`, none earlier than `from`. */
export const nightsBeside = (
  night: string,
  nights: string[],
  from = ''
): { previous?: string; next?: string } => ({
  previous: nights.filter((key) => key >= from && key < night).at(-1),
  next: nights.find((key) => key >= from && key > night),
});

/** "THU 12.17": the dateline day without its year. */
export const shortNight = (date: Date): string => formatLocalDatelineDay(date).slice(0, -3);

/** How many matches a night holds for each tab. */
export interface NightCounts {
  completed: number;
  /** Everything without a result, called-off matches included. */
  upcoming: number;
  /** The upcoming ones that still need a score. */
  open: number;
}

export const countNight = (matches: Match[] | undefined, night: string): NightCounts => {
  const counts = { completed: 0, upcoming: 0, open: 0 };
  matches?.forEach((match) => {
    if (leagueNightKey(match.date) !== night) return;
    if (isMatchCompleted(match)) counts.completed += 1;
    else counts.upcoming += 1;
    if (isMatchOpenForScoring(match)) counts.open += 1;
  });
  return counts;
};
