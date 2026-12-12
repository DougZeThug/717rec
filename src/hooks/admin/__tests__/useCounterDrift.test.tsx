import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CounterDriftRow } from '@/services/admin/DriftService';

import { useCounterDrift, useReconcileCounters } from '../useCounterDrift';

const mockFetchDrift = vi.fn();
const mockReconcile = vi.fn();

vi.mock('@/services/admin/DriftService', () => ({
  DriftService: {
    fetchDrift: () => mockFetchDrift(),
    reconcile: () => mockReconcile(),
  },
}));

const setup = <T,>(useHook: () => T) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  const { result } = renderHook(useHook, { wrapper });
  return { result, queryClient, invalidateSpy };
};

const driftRow: CounterDriftRow = {
  team_id: 'team-1',
  name: 'Bag Slingers',
  counter_wins: 4,
  derived_wins: 3,
  counter_losses: 1,
  derived_losses: 1,
  counter_game_wins: 9,
  derived_game_wins: 7,
  counter_game_losses: 3,
  derived_game_losses: 3,
};

describe("useCounterDrift pins today's behaviour", () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads the drift rows under the admin counter-drift key', async () => {
    mockFetchDrift.mockResolvedValue([driftRow]);
    const { result, queryClient } = setup(() => useCounterDrift());

    await waitFor(() => expect(result.current.data).toEqual([driftRow]));

    expect(mockFetchDrift).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(['admin', 'counter-drift'])).toEqual([driftRow]);
  });
});

describe("useReconcileCounters pins today's behaviour", () => {
  beforeEach(() => vi.clearAllMocks());

  it('after a repair, refreshes the drift card and every teams query', async () => {
    mockReconcile.mockResolvedValue(2);
    const { result, invalidateSpy } = setup(() => useReconcileCounters());

    await expect(result.current.mutateAsync()).resolves.toBe(2);

    expect(mockReconcile).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin', 'counter-drift'] });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['teams'] });
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
  });

  it('refreshes nothing when the repair fails', async () => {
    mockReconcile.mockRejectedValue(new Error('reconcile failed'));
    const { result, invalidateSpy } = setup(() => useReconcileCounters());

    await expect(result.current.mutateAsync()).rejects.toThrow('reconcile failed');

    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
