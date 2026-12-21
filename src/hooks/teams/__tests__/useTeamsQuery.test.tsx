import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFetchTeamsWithOptions } = vi.hoisted(() => ({ mockFetchTeamsWithOptions: vi.fn() }));

vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamsWithOptions: mockFetchTeamsWithOptions,
}));

import { TEAMS_QUERY_KEY, useTeamsQuery } from '../useTeamsQuery';

let activeClient: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => {
  activeClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: activeClient }, children);
};

// The plain list reads the full list (Hidden included) and filters it.
const FULL_LIST_KEY = [TEAMS_QUERY_KEY, { includeHidden: true }];

const observerInterval = () =>
  activeClient.getQueryCache().find({ queryKey: FULL_LIST_KEY })?.observers[0]?.options
    .refetchInterval;

describe('useTeamsQuery polling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchTeamsWithOptions.mockResolvedValue([]);
  });

  it('does not poll by default', async () => {
    const { result } = renderHook(() => useTeamsQuery(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(observerInterval()).toBe(false);
  });

  it('polls on league night for pages that ask for live data', async () => {
    const { result } = renderHook(() => useTeamsQuery(undefined, true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const interval = observerInterval();
    expect(typeof interval).toBe('function');
    const query = activeClient.getQueryCache().find({ queryKey: FULL_LIST_KEY });
    const wait = (interval as (q: unknown) => number | false)(query);
    expect(typeof wait).toBe('number');
    expect(wait).toBeGreaterThanOrEqual(60_000);
  });
});

describe('useTeamsQuery sharing one read', () => {
  const team = (id: string, divisionName: string) => ({ id, name: id, divisionName });

  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchTeamsWithOptions.mockResolvedValue([
      team('a', 'Competitive'),
      team('h', 'Hidden'),
      team('b', 'Recreational'),
    ]);
  });

  it('serves the plain and the full list from one read', async () => {
    const { result } = renderHook(
      () => ({ plain: useTeamsQuery(), full: useTeamsQuery({ includeHidden: true }) }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.plain.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.full.isSuccess).toBe(true));

    expect(mockFetchTeamsWithOptions).toHaveBeenCalledTimes(1);
    expect(mockFetchTeamsWithOptions).toHaveBeenCalledWith({ includeHidden: true });
    expect(result.current.plain.data?.map((t) => t.id)).toEqual(['a', 'b']);
    expect(result.current.full.data?.map((t) => t.id)).toEqual(['a', 'h', 'b']);
  });

  it('keeps the same filtered list between renders', async () => {
    const { result, rerender } = renderHook(() => useTeamsQuery(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const first = result.current.data;
    rerender();
    expect(result.current.data).toBe(first);
  });

  it('still reads one division on its own', async () => {
    renderHook(() => useTeamsQuery({ divisionId: 'd1' }), { wrapper });
    await waitFor(() =>
      expect(mockFetchTeamsWithOptions).toHaveBeenCalledWith({ divisionId: 'd1' })
    );
  });
});
