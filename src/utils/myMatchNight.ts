import type { Match } from '@/types';
import { leagueNightKey } from '@/utils/leagueNight';
import { isMatchCompleted, isMatchOpenForScoring } from '@/utils/matchStatus';

/**
 * Hours after its start time that an unscored match counts as overdue.
 *
 * The same boundary as the `v_pending_matches` view (Pending Scores):
 * `date <= now - 16 hours` (supabase/migrations/20250821121435_*.sql). A 9 PM
 * match is still "tonight" at 12:30 AM, and owed a score by 1 PM the next day.
 */
export const OVERDUE_AFTER_HOURS = 16;

const OVERDUE_AFTER_MS = OVERDUE_AFTER_HOURS * 60 * 60 * 1000;

/** The match's start as epoch milliseconds, or null with no usable date. */
const startMs = (match: Match): number | null => {
  if (!match.date) return null;
  const ms = new Date(match.date).getTime();
  return Number.isNaN(ms) ? null : ms;
};

/**
 * True when a match still needs a score and started at least
 * {@link OVERDUE_AFTER_HOURS} hours ago. A match with no date is never overdue.
 */
export const isMatchOverdue = (match: Match, now: Date): boolean => {
  if (!isMatchOpenForScoring(match)) return false;
  const start = startMs(match);
  return start !== null && start <= now.getTime() - OVERDUE_AFTER_MS;
};

/**
 * The next instant one of `matches` becomes overdue: the earliest
 * start + {@link OVERDUE_AFTER_HOURS} hours that is still after `now`, among
 * open matches with a date. Null when no match will become overdue.
 *
 * A page left open uses this to know when to look at the clock again.
 */
export const nextOverdueBoundary = (matches: Match[], now: Date): Date | null => {
  let earliest: number | null = null;
  for (const match of matches) {
    if (!isMatchOpenForScoring(match)) continue;
    const start = startMs(match);
    if (start === null) continue;
    const boundary = start + OVERDUE_AFTER_MS;
    if (boundary <= now.getTime()) continue;
    if (earliest === null || boundary < earliest) earliest = boundary;
  }
  return earliest === null ? null : new Date(earliest);
};

export interface MyMatchNight {
  /** Every match the card shows, oldest first. */
  night: Match[];
  /** True when `night` is the fallback: the last night already played. */
  isPrevious: boolean;
  /** Overdue matches that are not in `night`, oldest first. */
  overdue: Match[];
}

/** Oldest first. A match with no date goes last; ties keep their order. */
const byStart = (a: Match, b: Match): number => {
  const aMs = startMs(a);
  const bMs = startMs(b);
  if (aMs === null) return bMs === null ? 0 : 1;
  if (bMs === null) return -1;
  return aMs - bMs;
};

/**
 * Which of a team's matches the home card shows.
 *
 * - The active night is the earliest league night (league time, not device
 *   time) with an open match that is not overdue. The card shows every match of
 *   that night, played or not, so a night with one final and one open match
 *   shows both. An unscored match from an earlier week no longer hides tonight.
 * - With no such night: open matches with no date, if any.
 * - Else the most recent night with a completed match (`isPrevious`).
 *
 * Overdue matches not on the card are returned apart, for the "Score owed" line.
 * Postponed and canceled matches never show.
 *
 * `matches` is all of the team's active-season matches, in any order.
 */
export const pickMyMatchNight = (matches: Match[], now: Date): MyMatchNight => {
  const sorted = [...matches].sort(byStart);
  const nightOf = (match: Match) => leagueNightKey(match.date);
  const shown = (match: Match) => isMatchCompleted(match) || isMatchOpenForScoring(match);

  const activeKeys = sorted
    .filter((match) => isMatchOpenForScoring(match) && !isMatchOverdue(match, now))
    .map(nightOf)
    .filter((key): key is string => key !== null);

  let night: Match[] = [];
  let isPrevious = false;

  if (activeKeys.length > 0) {
    const activeKey = activeKeys.reduce((earliest, key) => (key < earliest ? key : earliest));
    night = sorted.filter((match) => shown(match) && nightOf(match) === activeKey);
  } else {
    const undated = sorted.filter((match) => isMatchOpenForScoring(match) && !nightOf(match));
    if (undated.length > 0) {
      night = undated;
    } else {
      const playedKeys = sorted
        .filter(isMatchCompleted)
        .map(nightOf)
        .filter((key): key is string => key !== null);
      if (playedKeys.length > 0) {
        const lastKey = playedKeys.reduce((latest, key) => (key > latest ? key : latest));
        night = sorted.filter((match) => isMatchCompleted(match) && nightOf(match) === lastKey);
        isPrevious = true;
      }
    }
  }

  const onCard = new Set(night.map((match) => match.id));
  const overdue = sorted.filter((match) => isMatchOverdue(match, now) && !onCard.has(match.id));

  return { night, isPrevious, overdue };
};
