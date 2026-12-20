import { useEffect, useState } from 'react';

import { leagueTodayKey } from '@/utils/leagueNight';

export interface StartCountdown {
  text: string;
  /** 0-100. Fills up over the 12 hours before the start. */
  percent: number;
  /**
   * True once a readable start time has passed. An unreadable start time never
   * counts as started, even though its text reads "Event started".
   */
  started: boolean;
  /**
   * True once the league day (Eastern) of a passed start time is over: today in
   * league time is a later day. A 7 PM start is over at Eastern midnight.
   */
  dayOver: boolean;
}

const COUNTDOWN_WINDOW_MS = 12 * 60 * 60 * 1000;
const TICK_MS = 60000;
const IDLE_COUNTDOWN: StartCountdown = { text: '', percent: 0, started: false, dayOver: false };

/** Countdown text and progress for an event that starts at `startTime`. */
export const getStartCountdown = (startTime: Date, now: Date): StartCountdown => {
  const startDiff = startTime.getTime() - now.getTime();

  // `!(x > 0)`, not `x <= 0`: an invalid start date gives NaN, which has always
  // read as "Event started" here, never as "Starting now".
  if (!(startDiff > 0)) {
    const started = !Number.isNaN(startDiff);
    // `leagueTodayKey(startTime)` is the league day the start falls on.
    const dayOver = started && leagueTodayKey(now) > leagueTodayKey(startTime);
    return { text: 'Event started', percent: 100, started, dayOver };
  }

  const hours = Math.floor(startDiff / (1000 * 60 * 60));
  const minutes = Math.floor((startDiff % (1000 * 60 * 60)) / (1000 * 60));
  const percent = Math.max(0, Math.min(100, 100 - (startDiff / COUNTDOWN_WINDOW_MS) * 100));

  const ahead = { started: false, dayOver: false };
  if (hours > 0) return { text: `${hours}h ${minutes}m until start`, percent, ...ahead };
  if (minutes > 0) return { text: `${minutes}m until start`, percent, ...ahead };
  return { text: 'Starting now', percent: 100, ...ahead };
};

const countdownFor = (startTimeStr?: string | null): StartCountdown =>
  startTimeStr ? getStartCountdown(new Date(startTimeStr), new Date()) : IDLE_COUNTDOWN;

interface CountdownState {
  /** The start time this value was worked out for. */
  startTimeStr?: string | null;
  countdown: StartCountdown;
}

/**
 * Keeps a start countdown up to date once a minute, and at once when the page
 * comes back into view (a phone that slept may not have run the timer). Idle
 * when there is no start time.
 */
export const useStartCountdown = (startTimeStr?: string | null): StartCountdown => {
  // Worked out on the first render, not after it: a card whose start time has
  // passed must never draw its sign-up form, not even for one frame.
  const [state, setState] = useState<CountdownState>(() => ({
    startTimeStr,
    countdown: countdownFor(startTimeStr),
  }));

  useEffect(() => {
    // Explicit `undefined`: this effect returns a cleanup on the other path.
    if (!startTimeStr) return undefined;

    const updateCountdown = () => {
      setState({ startTimeStr, countdown: countdownFor(startTimeStr) });
    };

    const updateWhenVisible = () => {
      if (document.visibilityState === 'visible') updateCountdown();
    };

    updateCountdown();
    const intervalId = setInterval(updateCountdown, TICK_MS);
    document.addEventListener('visibilitychange', updateWhenVisible);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', updateWhenVisible);
    };
  }, [startTimeStr]);

  // A value left from an earlier start time is stale (or, with no start time,
  // there is nothing to count down to): work it out for this one right away.
  return state.startTimeStr === startTimeStr ? state.countdown : countdownFor(startTimeStr);
};
