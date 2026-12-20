import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/history/TeamPlayoffBracketsService', () => ({
  fetchTeamPlayoffBrackets: vi.fn(),
}));

import { fetchTeamPlayoffBrackets } from '@/services/history/TeamPlayoffBracketsService';

import { useTeamPlayoffBrackets } from '../useTeamPlayoffBrackets';

const TEAM_ID = '11111111-1111-4111-8111-111111111111';

let queryClient: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe('useTeamPlayoffBrackets', () => {
  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it("reads the team's brackets once it has a team id", async () => {
    const brackets = [{ bracketId: 'b1', seasonId: 's1', drawable: true }];
    vi.mocked(fetchTeamPlayoffBrackets).mockResolvedValue(brackets);

    const { result } = renderHook(() => useTeamPlayoffBrackets(TEAM_ID), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(brackets));
    expect(fetchTeamPlayoffBrackets).toHaveBeenCalledWith(TEAM_ID);
  });

  it('stays idle without a team id', () => {
    const { result } = renderHook(
      ({ teamId }: { teamId?: string }) => useTeamPlayoffBrackets(teamId),
      { wrapper, initialProps: {} }
    );

    expect(fetchTeamPlayoffBrackets).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe('idle');
  });
});
