import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/rankings/RankingCareerService', () => ({
  fetchAllTeamsCareerPowerScores: vi.fn(),
}));

import { fetchAllTeamsCareerPowerScores } from '@/services/rankings/RankingCareerService';

import { type TeamCareerData, useAllTeamsCareerPowerScores } from '../useAllTeamsCareerPowerScores';

const rows: TeamCareerData[] = [
  {
    teamId: 't1',
    teamName: 'Team One',
    divisionName: 'Competitive',
    seasonData: [{ seasonId: 'fall', seasonName: 'Fall 2025', powerScore: 71.2, seasonOrder: 1 }],
  },
];

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe('useAllTeamsCareerPowerScores', () => {
  it('reads every team’s Power Score by season', async () => {
    vi.mocked(fetchAllTeamsCareerPowerScores).mockResolvedValue(rows);

    const { result } = renderHook(() => useAllTeamsCareerPowerScores(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(rows);
    expect(fetchAllTeamsCareerPowerScores).toHaveBeenCalledTimes(1);
  });

  it('holds the read back while the chart card is closed', () => {
    const { result } = renderHook(() => useAllTeamsCareerPowerScores({ enabled: false }), {
      wrapper,
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(fetchAllTeamsCareerPowerScores).not.toHaveBeenCalled();
  });
});
