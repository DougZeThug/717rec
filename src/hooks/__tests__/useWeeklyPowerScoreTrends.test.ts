import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/rankings/RankingTrendsService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/rankings/RankingTrendsService')>();
  // The real pick runs; only the read is faked.
  return { ...actual, fetchWeeklyPowerScoreTrends: vi.fn() };
});

import { fetchWeeklyPowerScoreTrends } from '@/services/rankings/RankingTrendsService';

import { useWeeklyPowerScoreTrends } from '../useWeeklyPowerScoreTrends';

const trend = (teamId: string, delta: number) => ({
  teamId,
  teamName: teamId,
  division: 'Open',
  currentScore: 50 + delta,
  previousScore: 50,
  delta,
  percentChange: (delta / 50) * 100,
  currentWeek: 4,
  previousWeek: 3,
});

const createClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

const wrapperFor =
  (queryClient: QueryClient) =>
  ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);

describe('useWeeklyPowerScoreTrends', () => {
  beforeEach(() => {
    vi.mocked(fetchWeeklyPowerScoreTrends).mockResolvedValue({
      trends: [trend('ash', -4), trend('elm', 6), trend('pine', 9), trend('birch', -7)],
      hasData: true,
      latestWeek: 4,
    });
  });

  // The home page asks for the top 3 risers and the top faller. Each used to
  // run the same six queries.
  it('serves the risers and the faller from one read', async () => {
    const wrapper = wrapperFor(createClient());

    const risers = renderHook(() => useWeeklyPowerScoreTrends('up', 3), { wrapper });
    const faller = renderHook(() => useWeeklyPowerScoreTrends('down', 1), { wrapper });

    await waitFor(() => expect(risers.result.current.data).toBeDefined());
    await waitFor(() => expect(faller.result.current.data).toBeDefined());
    expect(risers.result.current.data?.trends.map((t) => t.teamId)).toEqual(['pine', 'elm']);
    expect(faller.result.current.data?.trends.map((t) => t.teamId)).toEqual(['birch']);
    expect(faller.result.current.data?.latestWeek).toBe(4);
    expect(fetchWeeklyPowerScoreTrends).toHaveBeenCalledTimes(1);
  });

  it('keeps the root a season rollover invalidates, and refetches under it', async () => {
    const queryClient = createClient();
    const { result } = renderHook(() => useWeeklyPowerScoreTrends('up', 3), {
      wrapper: wrapperFor(queryClient),
    });
    await waitFor(() => expect(result.current.data).toBeDefined());

    await queryClient.invalidateQueries({ queryKey: ['weekly-power-score-trends'] });

    expect(fetchWeeklyPowerScoreTrends).toHaveBeenCalledTimes(2);
  });
});
