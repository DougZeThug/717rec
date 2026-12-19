import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

import { MAX_OVERDUE_CLOCK_WAIT_MS, useOverdueClock } from '../useOverdueClock';

const HOUR = 60 * 60 * 1000;
// Thu 7 May 2026, 7 PM EDT. Overdue at 11 AM EDT Friday (15:00 UTC).
const START = new Date('2026-05-07T23:00:00Z');
const BOUNDARY = START.getTime() + 16 * HOUR;

const openMatch = (id: string, date: Date) =>
  ({
    id,
    team1Id: 'team-1',
    team2Id: 'team-2',
    date: date.toISOString(),
    iscompleted: false,
  }) as Match;

describe('useOverdueClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('moves "now" just past the boundary while the page stays open', () => {
    // Friday 10:59 AM EDT, one minute before the match turns overdue.
    vi.setSystemTime(new Date(BOUNDARY - 60 * 1000));
    const matches = [openMatch('m-7pm', START)];
    const { result } = renderHook(() => useOverdueClock(matches));
    const first = result.current;

    act(() => {
      vi.advanceTimersByTime(59 * 1000);
    });
    expect(result.current).toBe(first);

    act(() => {
      vi.advanceTimersByTime(2 * 1000);
    });
    expect(result.current.getTime()).toBeGreaterThanOrEqual(BOUNDARY);
    // Nothing left to turn overdue, so no timer is left running.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits at most the cap, then sets a new timer for the same boundary', () => {
    // A week before the boundary.
    vi.setSystemTime(new Date(BOUNDARY - 7 * 24 * HOUR));
    const matches = [openMatch('m-7pm', START)];
    const { result } = renderHook(() => useOverdueClock(matches));
    const first = result.current;

    act(() => {
      vi.advanceTimersByTime(MAX_OVERDUE_CLOCK_WAIT_MS);
    });
    expect(result.current).not.toBe(first);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('sets no timer when no match can turn overdue', () => {
    vi.setSystemTime(new Date(BOUNDARY + HOUR));
    renderHook(() => useOverdueClock([openMatch('m-7pm', START)]));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the timer on unmount', () => {
    vi.setSystemTime(new Date(BOUNDARY - HOUR));
    const matches = [openMatch('m-7pm', START)];
    const { unmount } = renderHook(() => useOverdueClock(matches));
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('replaces the timer when new matches bring an earlier boundary', () => {
    vi.setSystemTime(new Date(BOUNDARY - HOUR));
    const { result, rerender } = renderHook(({ matches }) => useOverdueClock(matches), {
      initialProps: { matches: [openMatch('m-7pm', START)] },
    });
    const first = result.current;

    // A refetch brings a match whose boundary is 10 minutes away.
    const earlier = new Date(START.getTime() - 50 * 60 * 1000);
    rerender({ matches: [openMatch('m-610pm', earlier), openMatch('m-7pm', START)] });
    expect(vi.getTimerCount()).toBe(1);

    act(() => {
      vi.advanceTimersByTime(10 * 60 * 1000 + 1);
    });
    expect(result.current).not.toBe(first);
  });

  it('wakes at the boundary a caller passes in, not only the overdue one', () => {
    vi.setSystemTime(new Date(BOUNDARY - 10 * 60 * 1000));
    const matches: Match[] = [];
    const wake = new Date(BOUNDARY);
    const nextBoundary = (_m: Match[], now: Date) => (now < wake ? wake : null);
    const { result } = renderHook(() => useOverdueClock(matches, nextBoundary));
    const first = result.current;

    act(() => {
      vi.advanceTimersByTime(10 * 60 * 1000 + 1000);
    });

    expect(result.current).not.toBe(first);
    expect(result.current.getTime()).toBeGreaterThanOrEqual(BOUNDARY);
  });
});
