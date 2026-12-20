import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFetchTeamSeasonResults } = vi.hoisted(() => ({
  mockFetchTeamSeasonResults: vi.fn(),
}));

vi.mock('@/services/teamSeasonStats/fetchTeamSeasonResults', () => ({
  fetchTeamSeasonResults: mockFetchTeamSeasonResults,
}));

import { useTeamSeasonResults } from '../useTeamSeasonResults';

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
