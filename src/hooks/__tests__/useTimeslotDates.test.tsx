import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTimeslotDates } from '../useTimeslotDates';

const mockFetchTimeslotDates = vi.fn();

vi.mock('@/services/timeslots/TimeslotService', () => ({
  TimeslotService: { fetchTimeslotDates: () => mockFetchTimeslotDates() },
}));

const setup = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  const { result } = renderHook(() => useTimeslotDates(), { wrapper });
  return { result, queryClient };
};

describe("useTimeslotDates pins today's behaviour", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => onlineManager.setOnline(true));

  it('returns the posted nights from TimeslotService as given, under the timeslot-dates key', async () => {
    const dates = ['2027-04-08', '2027-04-01'];
    mockFetchTimeslotDates.mockResolvedValue(dates);
    const { result, queryClient } = setup();

    await waitFor(() => expect(result.current.timeslotDates).toEqual(dates));

    expect(mockFetchTimeslotDates).toHaveBeenCalledTimes(1);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(queryClient.getQueryData(['timeslot-dates'])).toEqual(dates);
  });

  // An empty list from a read that failed must not pass for a season with no nights.
  it('reports a read that failed, but not a failed refresh of the nights it has', async () => {
    mockFetchTimeslotDates.mockResolvedValueOnce(['2027-04-08']);
    mockFetchTimeslotDates.mockRejectedValue(new Error('boom'));
    const { result } = setup();
    await waitFor(() => expect(result.current.timeslotDates).toHaveLength(1));

    await act(() => result.current.refetch());

    expect(mockFetchTimeslotDates.mock.calls.length).toBeGreaterThan(1);
    expect(result.current).toMatchObject({ error: null, timeslotDates: ['2027-04-08'] });
  }, 15_000);

  // Offline the read waits. That is not "no nights", and not a wait to show.
  it('reports that it does not know offline, and reads the nights once online', async () => {
    mockFetchTimeslotDates.mockResolvedValue(['2027-04-08']);
    onlineManager.setOnline(false);
    const { result } = setup();
    expect(result.current).toMatchObject({ timeslotDates: [], isLoading: false });
    expect(result.current.error).not.toBeNull();

    act(() => onlineManager.setOnline(true));

    await waitFor(() => expect(result.current.timeslotDates).toEqual(['2027-04-08']));
    expect(result.current.error).toBeNull();
  });

  it('shows an empty list while the first read is pending (no earlier dates to keep)', () => {
    mockFetchTimeslotDates.mockImplementation(() => new Promise<string[]>(() => undefined));
    const { result } = setup();

    expect(result.current.timeslotDates).toEqual([]);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
  });
});
