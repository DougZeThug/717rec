import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useMatchTimeslots } from '../useMatchTimeslots';

const mockFetch = vi.hoisted(() => vi.fn());

vi.mock('@/services/matches/MatchReadService', () => ({
  fetchMatchTimeslots: (date: string) => mockFetch(date),
}));

const THIS_WEEK = new Date(2026, 11, 17);
const NEXT_WEEK = new Date(2026, 11, 24);

const row = (id: string, team_id: string, timeslot: string, overrides = {}) => ({
  id,
  team_id,
  timeslot,
  match_date: '2026-12-17',
  is_back_to_back: false,
  match_sequence: null,
  ...overrides,
});

const setup = (date: Date | null) => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const view = renderHook((night: Date | null) => useMatchTimeslots(night), {
    wrapper,
    initialProps: date,
  });
  return { ...view, queryClient };
};

describe('useMatchTimeslots', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('groups each team once, and still hands over the second back-to-back slot', async () => {
    mockFetch.mockResolvedValue([
      row('a1', 'a', '6:30 PM', { is_back_to_back: true, match_sequence: 1 }),
      row('a2', 'a', '7:00 PM', { is_back_to_back: true, match_sequence: 2 }),
      row('b', 'b', '7:00 PM'),
    ]);
    const { result } = setup(THIS_WEEK);
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const grouped = Object.entries(result.current.groupedTimeslots).map(
      ([time, rows]) => `${time}: ${rows.map(({ id }) => id).join(' ')}`
    );
    expect(grouped).toEqual(['6:30 PM: a1', '7:00 PM: b']);
    expect(result.current.timeslots.map(({ id }) => id)).toEqual(['a1', 'a2', 'b']);
  });

  // The old night's teams used to stand under the new date until its own came.
  it('is loading, and empty, when the night changes', async () => {
    mockFetch.mockResolvedValueOnce([row('a', 'a', '6:30 PM')]);
    const { result, rerender } = setup(THIS_WEEK);
    await waitFor(() => expect(result.current.timeslots).toHaveLength(1));

    mockFetch.mockResolvedValueOnce([]);
    rerender(NEXT_WEEK);

    expect(result.current).toMatchObject({ isLoading: true, timeslots: [], groupedTimeslots: {} });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockFetch).toHaveBeenLastCalledWith('2026-12-24');
  });

  it('keeps the same night on screen while it is read again', async () => {
    mockFetch.mockResolvedValueOnce([row('a', 'a', '6:30 PM')]);
    const { result, queryClient } = setup(THIS_WEEK);
    await waitFor(() => expect(result.current.timeslots).toHaveLength(1));

    let finish: (rows: unknown[]) => void = () => undefined;
    mockFetch.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    act(() => {
      queryClient.invalidateQueries({ queryKey: ['match-timeslots'] }).catch(() => undefined);
    });
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));

    expect(result.current).toMatchObject({ isLoading: false, timeslots: [{ id: 'a' }] });
    act(() => finish([row('b', 'b', '7:00 PM')]));
    await waitFor(() => expect(result.current.timeslots[0].id).toBe('b'));
  });

  // An empty list from a read that failed must not pass for an empty night.
  it('reports a read that failed, but not a failed refresh of a night it has', async () => {
    mockFetch.mockRejectedValue(new Error('boom'));
    const { result, queryClient } = setup(THIS_WEEK);
    await waitFor(() => expect(result.current.error).toBe('boom'), { timeout: 5000 });
    expect(result.current.isLoading).toBe(false);

    mockFetch.mockResolvedValueOnce([row('a', 'a', '6:30 PM')]);
    await act(() => result.current.refetch());
    await waitFor(() => expect(result.current.error).toBeNull());
    expect(result.current.timeslots).toHaveLength(1);

    await act(() => queryClient.refetchQueries({ queryKey: ['match-timeslots'] }));
    expect(result.current).toMatchObject({ error: null, timeslots: [{ id: 'a' }] });
  }, 15_000);

  it('does nothing without a night', () => {
    const { result } = setup(null);

    expect(result.current).toMatchObject({ isLoading: false, timeslots: [] });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('stays empty, and reads nothing, when asked to read again without a night', async () => {
    const { result } = setup(null);

    await act(async () => {
      await result.current.refetch();
    });

    expect(mockFetch).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ isLoading: false, error: null });
    expect(result.current.timeslots).toEqual([]);
    expect(result.current.groupedTimeslots).toEqual({});
  });
});
