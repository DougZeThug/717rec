import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFetchTeamsWithOptions } = vi.hoisted(() => ({ mockFetchTeamsWithOptions: vi.fn() }));

vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamsWithOptions: mockFetchTeamsWithOptions,
}));

import { useTeamsMap } from '../useTeamsQuery';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

const team = (id: string, divisionName: string) => ({ id, name: id, divisionName });

// Scheduling looks teams up by id. The plain map is the plain list: a team
// whose division is Hidden is left out.
describe('useTeamsMap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gives the plain teams by id, Hidden teams left out', async () => {
    mockFetchTeamsWithOptions.mockResolvedValue([
      team('a', 'Competitive'),
      team('h', 'Hidden'),
      team('b', 'Recreational'),
    ]);
    const { result } = renderHook(() => useTeamsMap(), { wrapper: createWrapper() });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.teams).toEqual({});

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(Object.keys(result.current.teams).sort()).toEqual(['a', 'b']);
    expect(result.current.teams.a).toEqual(team('a', 'Competitive'));
    expect(result.current.teams.b).toEqual(team('b', 'Recreational'));
    expect(result.current.error).toBeNull();
  });

  it('reads again on refetch and shows the new team', async () => {
    mockFetchTeamsWithOptions
      .mockResolvedValueOnce([team('a', 'Competitive')])
      .mockResolvedValueOnce([team('a', 'Competitive'), team('c', 'Competitive')]);
    const { result } = renderHook(() => useTeamsMap(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(Object.keys(result.current.teams)).toEqual(['a']);

    act(() => {
      result.current.refetch();
    });

    await waitFor(() => expect(result.current.teams.c).toBeDefined());
    expect(mockFetchTeamsWithOptions).toHaveBeenCalledTimes(2);
    expect(Object.keys(result.current.teams).sort()).toEqual(['a', 'c']);
  });

  it('gives the error and an empty map when the read fails', async () => {
    mockFetchTeamsWithOptions.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useTeamsMap(), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    expect(result.current.error?.message).toBe('boom');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.teams).toEqual({});
  });
});
