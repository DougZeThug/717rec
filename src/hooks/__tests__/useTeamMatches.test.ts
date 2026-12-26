import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTeamMatches } from '../useTeamMatches';

vi.mock('@/services/matches/MatchReadService', () => ({
  fetchTeamMatchesData: vi.fn(),
}));

import { fetchTeamMatchesData } from '@/services/matches/MatchReadService';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

const makeRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'match-1',
  team1_id: 'team-a',
  team2_id: 'team-b',
  team1_score: 2,
  team2_score: 1,
  date: '2026-04-01T18:00:00Z',
  location: 'Lane 1',
  iscompleted: false,
  winner_id: null,
  loser_id: null,
  round_number: 1,
  position: 1,
  bracket_id: null,
  match_type: 'regular',
  next_match_id: null,
  next_loser_match_id: null,
  best_of: 3,
  created_at: '2026-03-01T00:00:00Z',
  team1_game_wins: 2,
  team2_game_wins: 1,
  team1: { id: 'team-a', name: 'Alpha' },
  team2: { id: 'team-b', name: 'Beta' },
  ...overrides,
});

describe('useTeamMatches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty arrays and no loading when teamId is undefined', () => {
    const teamId: string | undefined = undefined;
    const { result } = renderHook(() => useTeamMatches(teamId), {
      wrapper: createWrapper(),
    });
    expect(result.current.upcomingMatches).toEqual([]);
    expect(result.current.pastMatches).toEqual([]);
    expect(result.current.isLoadingMatches).toBe(false);
  });

  it('reads nothing on a retry without a team id, and does not call it the off-season', async () => {
    const teamId: string | undefined = undefined;
    const { result } = renderHook(() => useTeamMatches(teamId), {
      wrapper: createWrapper(),
    });

    // A retry runs the read even while it is held back.
    await act(async () => {
      await result.current.refetchMatches();
    });

    expect(fetchTeamMatchesData).not.toHaveBeenCalled();
    expect(result.current.upcomingMatches).toEqual([]);
    expect(result.current.isOffSeason).toBe(false);
  });

  it('refreshes by itself, and on a return to the page, so a score confirmed elsewhere shows', async () => {
    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockResolvedValue([makeRow()]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useTeamMatches('team-a'), {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client }, children),
    });
    await waitFor(() => expect(result.current.isLoadingMatches).toBe(false));

    const query = client.getQueryCache().find({ queryKey: ['team-matches', 'team-a'] });
    const options = query?.observers[0]?.options;
    expect(options?.refetchOnWindowFocus).toBe(true);

    // TanStack hands the query to this function; it must still return a delay.
    const interval = options?.refetchInterval;
    expect(typeof interval).toBe('function');
    const wait = (interval as (q: unknown) => number | false)(query);
    expect(wait).toBeGreaterThanOrEqual(60_000);
    expect(wait).toBeLessThanOrEqual(60 * 60 * 1000);
  });

  it('shows loading state while fetching', () => {
    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(vi.fn()));
    const { result } = renderHook(() => useTeamMatches('team-a'), {
      wrapper: createWrapper(),
    });
    expect(result.current.isLoadingMatches).toBe(true);
  });

  it('splits completed and uncompleted matches correctly', async () => {
    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockResolvedValue([
      makeRow({ id: 'upcoming', iscompleted: false }),
      makeRow({ id: 'past', iscompleted: true }),
    ]);
    const { result } = renderHook(() => useTeamMatches('team-a'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoadingMatches).toBe(false));
    expect(result.current.upcomingMatches).toHaveLength(1);
    expect(result.current.upcomingMatches[0].id).toBe('upcoming');
    expect(result.current.pastMatches).toHaveLength(1);
    expect(result.current.pastMatches[0].id).toBe('past');
  });

  it('maps camelCase fields from snake_case DB rows', async () => {
    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockResolvedValue([makeRow()]);
    const { result } = renderHook(() => useTeamMatches('team-a'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoadingMatches).toBe(false));
    const match = result.current.upcomingMatches[0];
    expect(match.team1Id).toBe('team-a');
    expect(match.team2Id).toBe('team-b');
    expect(match.team1Score).toBe(2);
  });

  it('returns empty arrays when service returns null', async () => {
    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const { result } = renderHook(() => useTeamMatches('team-a'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoadingMatches).toBe(false));
    expect(result.current.upcomingMatches).toEqual([]);
    expect(result.current.pastMatches).toEqual([]);
    // Null is "no active season": the off-season, not a failure.
    expect(result.current.isOffSeason).toBe(true);
    expect(result.current.isMatchesError).toBe(false);
  });

  it('is not the off-season when the active season has matches', async () => {
    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    const { result } = renderHook(() => useTeamMatches('team-a'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoadingMatches).toBe(false));
    expect(result.current.isOffSeason).toBe(false);
  });

  it('propagates service errors to query error state', async () => {
    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('DB error'));
    const { result } = renderHook(() => useTeamMatches('team-a'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoadingMatches).toBe(false));
    expect(result.current.upcomingMatches).toEqual([]);
    expect(result.current.pastMatches).toEqual([]);
    expect(result.current.isOffSeason).toBe(false);
    // Nothing loaded before: a failure with nothing to show.
    expect(result.current.isMatchesError).toBe(true);
    expect(result.current.matchesError).toBeInstanceOf(Error);
  });

  // League night polls: one dropped refresh must not turn the held matches
  // into "couldn't load". matchesError still carries the error, but the team page
  // shows it only when isMatchesError is true.
  it('keeps the matches after a failed refresh, and does not call it a failed load', async () => {
    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockResolvedValue([makeRow()]);
    const { result } = renderHook(() => useTeamMatches('team-a'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.upcomingMatches).toHaveLength(1));

    (fetchTeamMatchesData as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('Failed to fetch')
    );
    await act(async () => {
      await result.current.refetchMatches();
    });

    await waitFor(() => expect(result.current.matchesError).toBeInstanceOf(Error));
    expect(result.current.isMatchesError).toBe(false);
    expect(result.current.upcomingMatches).toHaveLength(1);
  });
});
