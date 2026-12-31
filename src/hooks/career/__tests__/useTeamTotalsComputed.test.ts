import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTeamTotalsComputed } from '../useTeamTotalsComputed';

// useTeamTotalsComputed imports fetchCareerData straight from CareerService
vi.mock('@/services/career/CareerService', () => ({
  fetchCareerData: vi.fn(),
  fetchAllTeamsCareerData: vi.fn(),
}));

// The career power score reads live division weights, so it lives in services/career
vi.mock('@/services/career/calculateCareerPowerScore', () => ({
  calculateCareerPowerScore: vi.fn().mockResolvedValue(85.0),
}));

// Mock all career calculation utilities (they're pure functions, tested separately)
vi.mock('@/utils/career', () => ({
  calculateCareerMatchStats: vi.fn(() => ({
    career_match_wins: 10,
    career_match_losses: 5,
  })),
  calculateCareerSOS: vi.fn(() => 0.55),
  calculateCareerClutchRate: vi.fn(() => ({ clutch_rate: 0.6 })),
  calculateDivisionRecords: vi.fn(() => []),
  calculatePlayoffStats: vi.fn(() => ({
    career_playoff_wins: 3,
    career_playoff_losses: 1,
    competitive_playoff_wins: 2,
  })),
  calculateSweepRate: vi.fn(() => ({ sweep_rate: 0.4 })),
}));

vi.mock('@/utils/career/calculatePlayoffNarratives', () => ({
  calculatePlayoffConsistency: vi.fn(() => 0.75),
}));

vi.mock('@/utils/logger', () => ({
  debugLog: vi.fn(),
  errorLog: vi.fn(),
}));

// The league's career read: tested in useCareerRankings and careerCheck.
const league = vi.hoisted(() => ({ rows: undefined as object[] | undefined }));
vi.mock('@/hooks/useCareerRankings', () => ({
  useCareerRankings: () => ({ data: league.rows }),
}));

import { calculateCareerPowerScore } from '@/services/career/calculateCareerPowerScore';
import { fetchCareerData } from '@/services/career/CareerService';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

const mockCareerData = {
  seasonStats: [
    {
      champion: true,
      runner_up: false,
      division_name: 'Division A',
      playoff_rank: 1,
      seasons: { name: 'Spring 2025' },
    },
  ],
  currentMatches: [],
  archivedMatches: [],
  playoffMatches: [],
  teamDivisionMap: {},
  bracketDivisionWeights: {},
  bracketDivisionDisplayNames: {},
  bracketSeasonMap: {},
  teamDivisionWeight: 1,
  currentSeasonId: 'season-1',
};

describe('useTeamTotalsComputed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    league.rows = undefined;
  });

  it('does not fetch when teamId is empty string', () => {
    const { result } = renderHook(() => useTeamTotalsComputed(''), {
      wrapper: createWrapper(),
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.totals).toBeUndefined();
    expect(fetchCareerData).not.toHaveBeenCalled();
  });

  it('returns null totals when fetchCareerData returns null', async () => {
    (fetchCareerData as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const { result } = renderHook(() => useTeamTotalsComputed('team-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.totals).toBeNull();
  });

  it('computes and returns totals from career data', async () => {
    (fetchCareerData as ReturnType<typeof vi.fn>).mockResolvedValue(mockCareerData);
    const { result } = renderHook(() => useTeamTotalsComputed('team-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.totals).not.toBeNull();
    expect(result.current.totals?.career_match_wins).toBe(10);
    expect(result.current.totals?.championships).toBe(1);
    // The career power score comes from calculateCareerPowerScore, not from the
    // season rows, and the hook must hand it this team's own record.
    expect(result.current.totals?.career_power_score).toBe(85);
    expect(calculateCareerPowerScore).toHaveBeenCalledTimes(1);
    expect(calculateCareerPowerScore).toHaveBeenCalledWith(
      expect.objectContaining({
        teamId: 'team-1',
        championshipDivisions: ['Division A'],
        careerPlayoffWins: 3,
        careerPlayoffLosses: 1,
        competitivePlayoffWins: 2,
        teamDivisionWeight: 1,
        currentSeasonId: 'season-1',
      })
    );
  });

  // Passing `null` here would read as "this team has no season rows" and drop
  // the whole season history from the career score.
  it('leaves the pre-fetched season rows out so the score reads them itself', async () => {
    (fetchCareerData as ReturnType<typeof vi.fn>).mockResolvedValue(mockCareerData);
    const { result } = renderHook(() => useTeamTotalsComputed('team-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const input = (calculateCareerPowerScore as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(input.prefetchedSeasonStats).toBeUndefined();
    expect(input.prefetchedCurrentTeamData).toBeUndefined();
  });

  it('does not double-count playoff matches in sweep rate denominator', async () => {
    (fetchCareerData as ReturnType<typeof vi.fn>).mockResolvedValue(mockCareerData);
    const { calculateSweepRate } = await import('@/utils/career');
    renderHook(() => useTeamTotalsComputed('team-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(calculateSweepRate).toHaveBeenCalled());
    const calledWith = (calculateSweepRate as ReturnType<typeof vi.fn>).mock.calls[0][0];
    // 10 wins + 5 losses = 15; playoff wins/losses are already included in career_match_* totals
    expect(calledWith.totalMatches).toBe(15);
  });

  it('sets error when fetchCareerData throws', async () => {
    (fetchCareerData as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('Fetch failed'));
    const { result } = renderHook(() => useTeamTotalsComputed('team-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.totals).toBeUndefined();
  });

  it('hands back refetch so the page can retry a failed read', async () => {
    (fetchCareerData as ReturnType<typeof vi.fn>)
      .mockRejectedValueOnce(new Error('Fetch failed'))
      .mockResolvedValueOnce(mockCareerData);
    const { result } = renderHook(() => useTeamTotalsComputed('team-1'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));

    await result.current.refetch();

    await waitFor(() => expect(result.current.totals?.career_match_wins).toBe(10));
    expect(fetchCareerData).toHaveBeenCalledTimes(2);
  });

  describe('after a corrected result', () => {
    const sure = { low: 0, high: 0 };
    const check = (wins: number, records = { fall: '10 5 0 0 1 0 1' }) => ({
      wins: { low: wins, high: wins },
      losses: { low: -wins, high: -wins },
      gameWins: sure,
      gameLosses: sure,
      titles: sure,
      runnerUps: sure,
      seasonScores: sure,
      bonus: sure,
      isRecordKnown: true,
      areGamesKnown: true,
      isScoreKnown: true,
      doubtfulMatches: 0,
      deniedSeasons: new Set<string>(),
      records,
    });
    const winsShown = async (own: object | undefined, rows?: object[]) => {
      league.rows = rows;
      vi.mocked(fetchCareerData).mockResolvedValue({
        ...mockCareerData,
        seasonStats: [
          { ...mockCareerData.seasonStats[0], season_id: 'fall', match_wins: 10, match_losses: 5 },
        ],
        check: own,
      } as never);
      const { result } = renderHook(() => useTeamTotalsComputed('team-1'), {
        wrapper: createWrapper(),
      });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      return result.current.totals?.career_match_wins;
    };

    it('takes the answer of the team itself, until the league has one', async () => {
      expect(await winsShown(undefined)).toBe(10);
      expect(await winsShown(check(-1))).toBe(9);
      expect(await winsShown(check(-1), [{ teamId: 'team-1' }])).toBe(9);
      expect(await winsShown(check(-1), [{ teamId: 'team-1', check: check(-2) }])).toBe(8);
      expect(await winsShown(undefined, [{ teamId: 'team-1', check: check(-2) }])).toBe(8);
    });

    it('leaves the answer of the league out when it is about older records', async () => {
      // Other wins, then the same wins with another place.
      for (const fall of ['11 4 0 0 1 0 1', '10 5 0 0 1 0 2']) {
        const old = { teamId: 'team-1', check: check(-2, { fall }) };
        expect(await winsShown(undefined, [old])).toBe(10);
        expect(await winsShown(check(-1), [old])).toBe(9);
      }
    });
  });
});
