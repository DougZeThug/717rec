import { format } from 'date-fns';

import type { Match } from '@/types';
import { leagueNightKey, leagueTodayKey, nextThursday } from '@/utils/leagueNight';
import { isMatchCompleted, isMatchOpenForScoring } from '@/utils/matchStatus';

/** The nights with posted timeslots, or why the page does not know them. */
export type SlotNights = string[] | 'loading' | 'failed';

/** The league nights of the accepted matches, oldest first. A date nobody can read is no night. */
const nightsOf = (matches: Match[], accepts: (match: Match) => boolean): string[] =>
  matches
    .filter(accepts)
    .flatMap((match) => leagueNightKey(match.date) ?? [])
    .sort();

/** The upcoming Thursday in league time (today when today is Thursday there). */
export const upcomingThursdayKey = (now?: Date): string => format(nextThursday(now), 'yyyy-MM-dd');

/**
 * The night `/schedule` opens on when its address names none.
 *
 * The upcoming Thursday when it holds anything: a match, or posted timeslots
 * with no match row yet. Otherwise, on a Thursday, the next night to play,
 * because then the upcoming schedule matters more than last week's results. On
 * any other day, the last night played, so the morning after league night lands
 * on results and not on a blank page (UX audit SC-01).
 *
 * A night whose matches were all called off is not a night played, nor a night
 * still to come.
 *
 * Null: it cannot tell yet. A read that failed is not an empty league, so on a
 * Thursday with unknown timeslots the page stays on today.
 */
export const openingNight = (
  matches: Match[] | undefined,
  slotNights: SlotNights,
  now: Date = new Date()
): string | null => {
  if (!matches) return null;
  const thursday = upcomingThursdayKey(now);
  const posted = Array.isArray(slotNights) ? [...slotNights].sort() : [];
  if (posted.includes(thursday) || nightsOf(matches, () => true).includes(thursday)) {
    return thursday;
  }
  if (slotNights === 'loading') return null;

  const today = leagueTodayKey(now);
  const lastPlayed = nightsOf(matches, isMatchCompleted)
    .filter((night) => night <= today)
    .at(-1);
  const nextToPlay = nightsOf(matches, isMatchOpenForScoring).find((night) => night > today);
  const lastPosted = posted.filter((night) => night <= today).at(-1);

  if (thursday !== today) return lastPlayed ?? nextToPlay ?? lastPosted ?? thursday;
  if (slotNights === 'failed') return null;
  return nextToPlay ?? lastPosted ?? lastPlayed ?? thursday;
};
