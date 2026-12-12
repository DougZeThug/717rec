import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

  it('shows an empty list while the first read is pending (no earlier dates to keep)', () => {
    mockFetchTimeslotDates.mockImplementation(() => new Promise<string[]>(() => undefined));
    const { result } = setup();

    expect(result.current.timeslotDates).toEqual([]);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
  });
});
