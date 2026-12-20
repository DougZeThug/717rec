import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStartCountdown, useStartCountdown } from '../useStartCountdown';

const NOW = new Date('2026-01-15T12:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const startIn = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

describe('getStartCountdown', () => {
  it('shows hours and minutes when the start is an hour or more away', () => {
    const result = getStartCountdown(startIn(5 * HOUR + 30 * MINUTE), NOW);

    expect(result.text).toBe('5h 30m until start');
    // 100 - (5.5h / 12h) * 100
    expect(result.percent).toBeCloseTo(54.1667, 3);
  });

  it('shows only minutes in the last hour', () => {
    const result = getStartCountdown(startIn(45 * MINUTE), NOW);

    expect(result.text).toBe('45m until start');
    expect(result.percent).toBeCloseTo(93.75, 3);
  });

  it('shows 1h 0m at exactly one hour', () => {
    expect(getStartCountdown(startIn(HOUR), NOW).text).toBe('1h 0m until start');
  });

  it('says Starting now in the last minute', () => {
    expect(getStartCountdown(startIn(59 * 1000), NOW)).toEqual({
      text: 'Starting now',
      percent: 100,
      started: false,
      dayOver: false,
    });
  });

  it('says Event started at the start time and after it', () => {
    expect(getStartCountdown(startIn(0), NOW)).toEqual({
      text: 'Event started',
      percent: 100,
      started: true,
      dayOver: false,
    });
    expect(getStartCountdown(startIn(-HOUR), NOW)).toEqual({
      text: 'Event started',
      percent: 100,
      started: true,
      dayOver: false,
    });
  });

  it('is not started while the start is still ahead', () => {
    expect(getStartCountdown(startIn(5 * HOUR), NOW).started).toBe(false);
    expect(getStartCountdown(startIn(MINUTE), NOW).started).toBe(false);
    expect(getStartCountdown(startIn(1000), NOW).started).toBe(false);
  });

  // The text has always read "Event started" for an unreadable date. It must
  // not count as started: that would offer the live button on a typo.
  it('reads an invalid start date as Event started, but not as started', () => {
    expect(getStartCountdown(new Date('not a date'), NOW)).toEqual({
      text: 'Event started',
      percent: 100,
      started: false,
      dayOver: false,
    });
  });

  // League days in Eastern time: a 7 PM Thursday start (00:00 UTC Friday) is
  // over at midnight Eastern, not at midnight UTC or after 24 hours.
  it('says the start day is over once a later Eastern day has begun', () => {
    const start = new Date('2026-12-18T00:00:00Z'); // Thu Dec 17, 7 PM ET

    expect(getStartCountdown(start, new Date('2026-12-18T04:59:00Z')).dayOver).toBe(false);
    expect(getStartCountdown(start, new Date('2026-12-18T05:00:00Z')).dayOver).toBe(true);
    expect(getStartCountdown(start, new Date('2026-12-19T17:00:00Z')).dayOver).toBe(true);
  });

  it('keeps progress at 0 when the start is more than 12 hours away', () => {
    const result = getStartCountdown(startIn(30 * HOUR), NOW);

    expect(result.text).toBe('30h 0m until start');
    expect(result.percent).toBe(0);
  });
});

describe('useStartCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts empty and stays idle without a start time', () => {
    const { result } = renderHook(() => useStartCountdown());

    expect(result.current).toEqual({ text: '', percent: 0, started: false, dayOver: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows the countdown right away', () => {
    const { result } = renderHook(() => useStartCountdown(startIn(2 * HOUR).toISOString()));

    expect(result.current.text).toBe('2h 0m until start');
  });

  it('updates once a minute', () => {
    const { result } = renderHook(() => useStartCountdown(startIn(2 * HOUR).toISOString()));

    act(() => {
      vi.advanceTimersByTime(59 * 1000);
    });
    expect(result.current.text).toBe('2h 0m until start');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.text).toBe('1h 59m until start');
  });

  it('restarts when the start time changes', () => {
    const { result, rerender } = renderHook(({ start }) => useStartCountdown(start), {
      initialProps: { start: startIn(2 * HOUR).toISOString() },
    });

    rerender({ start: startIn(30 * MINUTE).toISOString() });

    expect(result.current.text).toBe('30m until start');
  });

  it('returns to the idle value when the start time is cleared', () => {
    const { result, rerender } = renderHook(({ start }) => useStartCountdown(start), {
      initialProps: { start: startIn(2 * HOUR).toISOString() as string | undefined },
    });
    expect(result.current.text).toBe('2h 0m until start');

    rerender({ start: undefined });

    expect(result.current).toEqual({ text: '', percent: 0, started: false, dayOver: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows an invalid start date as Event started, but never counts it as started', () => {
    const { result } = renderHook(() => useStartCountdown('not a date'));

    expect(result.current).toEqual({
      text: 'Event started',
      percent: 100,
      started: false,
      dayOver: false,
    });
  });

  // No flash: the very first render already knows, before any effect runs.
  it('knows on the first render that a past start time has started', () => {
    const renders: boolean[] = [];
    renderHook(() => {
      const countdown = useStartCountdown(startIn(-MINUTE).toISOString());
      renders.push(countdown.started);
      return countdown;
    });

    expect(renders[0]).toBe(true);
    expect(renders.every(Boolean)).toBe(true);
  });

  it('knows on the first render after a change that the new start time has passed', () => {
    const renders: boolean[] = [];
    const { rerender } = renderHook(
      ({ start }) => {
        const countdown = useStartCountdown(start);
        renders.push(countdown.started);
        return countdown;
      },
      { initialProps: { start: startIn(HOUR).toISOString() } }
    );
    const before = renders.length;

    rerender({ start: startIn(-HOUR).toISOString() });

    expect(renders.slice(0, before).every((started) => !started)).toBe(true);
    expect(renders[before]).toBe(true);
  });

  it('turns started on when the start time arrives', () => {
    const { result } = renderHook(() => useStartCountdown(startIn(MINUTE).toISOString()));
    expect(result.current.started).toBe(false);

    act(() => {
      vi.advanceTimersByTime(MINUTE);
    });

    expect(result.current).toEqual({
      text: 'Event started',
      percent: 100,
      started: true,
      dayOver: false,
    });
  });

  // A phone that slept may not have run the timer: coming back reads the clock.
  it('reads the clock again when the page comes back into view', () => {
    const { result } = renderHook(() => useStartCountdown(startIn(2 * HOUR).toISOString()));
    vi.setSystemTime(startIn(90 * MINUTE));

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current.text).toBe('30m until start');
  });

  it('stops the timer on unmount', () => {
    const { unmount } = renderHook(() => useStartCountdown(startIn(HOUR).toISOString()));
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
