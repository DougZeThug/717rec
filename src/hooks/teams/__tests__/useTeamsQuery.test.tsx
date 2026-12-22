import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFetchTeamsWithOptions } = vi.hoisted(() => ({ mockFetchTeamsWithOptions: vi.fn() }));

vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamsWithOptions: mockFetchTeamsWithOptions,
}));

import { fullTeamListQuery } from '../fullTeamListQuery';
import { TEAMS_QUERY_KEY, useTeamsArray, useTeamsMap, useTeamsQuery } from '../useTeamsQuery';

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

describe('fullTeamListQuery', () => {
  const team = (id: string, divisionName: string) => ({ id, name: id, divisionName });

  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchTeamsWithOptions.mockResolvedValue([team('a', 'Competitive'), team('h', 'Hidden')]);
  });

  // Career rankings await the full list outside a hook. The plain list on the
  // same page then draws from that read at once.
  it('reads the full list under the key the plain list shares', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const full = await client.fetchQuery(fullTeamListQuery());

    expect(fullTeamListQuery().queryKey).toEqual(FULL_LIST_KEY);
    expect(mockFetchTeamsWithOptions).toHaveBeenCalledWith({ includeHidden: true });
    expect(full.map((t) => t.id)).toEqual(['a', 'h']);

    const { result } = renderHook(() => useTeamsQuery(), {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client }, children),
    });
    // From the cache on the first render, with the Hidden team left out.
    expect(result.current.data?.map((t) => t.id)).toEqual(['a']);
  });
});

describe('useTeamsMap and useTeamsArray', () => {
  const team = (id: string, divisionName: string) => ({ id, name: id, divisionName });

  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchTeamsWithOptions.mockResolvedValue([
      team('a', 'Competitive'),
      team('h', 'Hidden'),
      team('b', 'Recreational'),
    ]);
  });

  it('gives the plain teams by id, and refetch reads again', async () => {
    const { result } = renderHook(() => useTeamsMap(), { wrapper });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.teams).toEqual({});
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // A Hidden team is left out of the plain list.
    expect(Object.keys(result.current.teams)).toEqual(['a', 'b']);
    expect(result.current.teams.b).toEqual(team('b', 'Recreational'));
    expect(result.current.error).toBeNull();

    act(() => {
      result.current.refetch();
    });
    await waitFor(() => expect(mockFetchTeamsWithOptions).toHaveBeenCalledTimes(2));
  });

  it('reports a failed read with no teams', async () => {
    mockFetchTeamsWithOptions.mockRejectedValue(new Error('teams are down'));

    const { result } = renderHook(() => useTeamsMap(), { wrapper });

    await waitFor(() => expect(result.current.error?.message).toBe('teams are down'));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.teams).toEqual({});
  });

  it('gives the plain teams as a list, empty until they arrive', async () => {
    const { result } = renderHook(() => useTeamsArray(), { wrapper });

    expect(result.current.teams).toEqual([]);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.teams.map((t) => t.id)).toEqual(['a', 'b']);
    expect(result.current.error).toBeNull();
  });
});
