import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFetchTeamSeasonResults, mockFetchAll } = vi.hoisted(() => ({
  mockFetchTeamSeasonResults: vi.fn(),
  mockFetchAll: vi.fn(),
}));

vi.mock('@/services/teamSeasonStats/fetchTeamSeasonResults', () => ({
  fetchTeamSeasonResults: mockFetchTeamSeasonResults,
  fetchAllTeamSeasonResults: mockFetchAll,
}));

import { useLastSeasonByTeam, useTeamSeasonResults } from '../useTeamSeasonResults';

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(
    QueryClientProvider,
    { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
    children
  );

const FALL = { seasonId: 's-fall', seasonName: 'Fall 2026' };

describe('useTeamSeasonResults', () => {
  beforeEach(() => {
    mockFetchTeamSeasonResults.mockResolvedValue([FALL]);
  });

  it("reads the team's seasons", async () => {
    const { result } = renderHook(() => useTeamSeasonResults('t-1'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([FALL]);
    expect(mockFetchTeamSeasonResults).toHaveBeenCalledWith('t-1');
  });

  it('stays idle without a team id', () => {
    const { result } = renderHook(
      ({ teamId }: { teamId?: string }) => useTeamSeasonResults(teamId),
      { wrapper, initialProps: {} }
    );

    expect(result.current.fetchStatus).toBe('idle');
    expect(mockFetchTeamSeasonResults).not.toHaveBeenCalled();
  });

  // The team page turns it off for a team with a result this season.
  it('stays idle when not enabled', () => {
    const { result } = renderHook(() => useTeamSeasonResults('t-1', false), { wrapper });

    expect(result.current.fetchStatus).toBe('idle');
    expect(mockFetchTeamSeasonResults).not.toHaveBeenCalled();
  });
});

describe('useLastSeasonByTeam', () => {
  const result = (teamId: string, seasonId: string, seasonStartDate: string, wins: number) => ({
    teamId,
    seasonId,
    seasonName: seasonId,
    seasonStartDate,
    divisionName: 'Competitive',
    matchWins: wins,
    matchLosses: 2,
    gameWins: wins * 2,
    gameLosses: 4,
    powerScore: 50,
    playoffRank: null,
    isChampion: false,
    isRunnerUp: false,
  });

  it("gives each team's newest season from one league-wide read", async () => {
    // The read is in season-then-team order, not newest first.
    mockFetchAll.mockResolvedValue([
      result('a', 'fall-2025', '2025-09-01', 3),
      result('a', 'fall-2026', '2026-09-01', 12),
      result('b', 'spring-2026', '2026-03-01', 9),
    ]);

    const { result: hook } = renderHook(() => useLastSeasonByTeam(true), { wrapper });

    await waitFor(() => expect(hook.current.isSuccess).toBe(true));
    expect(mockFetchAll).toHaveBeenCalledTimes(1);
    expect(hook.current.data?.get('a')).toMatchObject({ seasonId: 'fall-2026', matchWins: 12 });
    expect(hook.current.data?.get('b')).toMatchObject({ seasonId: 'spring-2026', matchWins: 9 });
  });

  it('stays idle when every listed team has a result this season', () => {
    const { result: hook } = renderHook(() => useLastSeasonByTeam(false), { wrapper });

    expect(hook.current.fetchStatus).toBe('idle');
    expect(mockFetchAll).not.toHaveBeenCalled();
  });
});
