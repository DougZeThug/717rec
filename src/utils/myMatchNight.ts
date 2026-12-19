import type { Match } from '@/types';
import { leagueNightKey, leagueTodayKey } from '@/utils/leagueNight';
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

export interface MyMatchCard extends MyMatchNight {
  /**
   * True when `night` is a finished night held on the card for its results
   * window (see holdFinishedNight). The label then prints the night's record.
   */
  isFinished: boolean;
  /** The next night to play, while a finished night is held. Empty otherwise. */
  next: Match[];
}

/** The latest start among `night`, as epoch milliseconds, or null. */
const lastStartMs = (night: Match[]): number | null => {
  let latest: number | null = null;
  for (const match of night) {
    const start = startMs(match);
    if (start !== null && (latest === null || start > latest)) latest = start;
  }
  return latest;
};

/**
 * The most recent league night that has begun (today or earlier, league time)
 * with a match on the card, when every one of those matches is final. Null when
 * that night still has a match to play, or there is none.
 */
const latestFinishedNight = (matches: Match[], now: Date): Match[] | null => {
  const today = leagueTodayKey(now);
  const byNight = new Map<string, Match[]>();
  for (const match of [...matches].sort(byStart)) {
    if (!isMatchCompleted(match) && !isMatchOpenForScoring(match)) continue;
    const key = leagueNightKey(match.date);
    if (!key || key > today) continue;
    byNight.set(key, [...(byNight.get(key) ?? []), match]);
  }
  if (byNight.size === 0) return null;
  const latestKey = [...byNight.keys()].reduce((latest, key) => (key > latest ? key : latest));
  const night = byNight.get(latestKey) ?? [];
  return night.every(isMatchCompleted) ? night : null;
};

/**
 * The end of a finished night's results window: its last start plus
 * {@link OVERDUE_AFTER_HOURS} hours, the same line a score turns overdue at.
 */
const resultsWindowEndMs = (night: Match[]): number | null => {
  const last = lastStartMs(night);
  return last === null ? null : last + OVERDUE_AFTER_MS;
};

/**
 * A separate step after pickMyMatchNight: a night whose matches are all final
 * stays on the card until its last start + {@link OVERDUE_AFTER_HOURS} hours
 * (a 7:00 and 8:30 PM Thursday stays until 12:30 PM Friday), so the night's
 * results do not vanish the moment next week's matches are posted. The night
 * that would have shown is returned as `next`, for one "Next" line.
 *
 * It never decides that a match is final or may be scored: it only moves a
 * night that is already all final to the front. Tonight's fixtures always win:
 * nothing is held over a night that is today in league time.
 */
export const holdFinishedNight = (pick: MyMatchNight, matches: Match[], now: Date): MyMatchCard => {
  const unchanged: MyMatchCard = { ...pick, isFinished: false, next: [] };
  const finished = latestFinishedNight(matches, now);
  const windowEnd = finished ? resultsWindowEndMs(finished) : null;
  if (!finished || windowEnd === null || now.getTime() >= windowEnd) return unchanged;

  const finishedKey = leagueNightKey(finished[0].date);
  const pickKey = pick.night.length > 0 ? leagueNightKey(pick.night[0].date) : null;

  // No later night: the card already falls back to this night. Print its record.
  if (pick.isPrevious) {
    return pickKey === finishedKey ? { ...unchanged, isFinished: true } : unchanged;
  }
  if (pick.night.length === 0) return unchanged;
  // The card is on a later night (or on matches with no date yet). Hold the
  // finished night in front of it, unless that later night is tonight.
  if (
    pickKey !== null &&
    (pickKey === leagueTodayKey(now) || !finishedKey || pickKey <= finishedKey)
  ) {
    return unchanged;
  }

  const onCard = new Set(finished.map((match) => match.id));
  return {
    night: finished,
    isPrevious: false,
    overdue: [...matches]
      .sort(byStart)
      .filter((match) => isMatchOverdue(match, now) && !onCard.has(match.id)),
    isFinished: true,
    next: pick.night,
  };
};

/** What the home card shows: pickMyMatchNight, then holdFinishedNight. */
export const pickMyMatchCard = (matches: Match[], now: Date): MyMatchCard =>
  holdFinishedNight(pickMyMatchNight(matches, now), matches, now);

/**
 * The next instant the home card can change by the clock alone: the next
 * overdue boundary, or the end of a finished night's results window, whichever
 * comes first. Null when neither is still to come.
 */
export const nextMyMatchCardBoundary = (matches: Match[], now: Date): Date | null => {
  const overdue = nextOverdueBoundary(matches, now)?.getTime() ?? null;
  const finished = latestFinishedNight(matches, now);
  const windowEnd = finished ? resultsWindowEndMs(finished) : null;
  const future = [overdue, windowEnd].filter(
    (ms): ms is number => ms !== null && ms > now.getTime()
  );
  return future.length > 0 ? new Date(Math.min(...future)) : null;
};
