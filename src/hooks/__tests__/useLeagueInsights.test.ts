import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Ranking } from '@/types';

import { useLeagueInsights } from '../useLeagueInsights';

vi.mock('@/hooks/useTeamRankings', () => ({
  useTeamRankings: vi.fn(),
}));

vi.mock('@/hooks/useWeeklyPowerScoreTrends', () => ({
  useWeeklyPowerScoreTrends: vi.fn(),
}));

vi.mock('@/hooks/rankings/useRankingsData', () => ({ useRankingsData: vi.fn() }));

import { useRankingsData } from '@/hooks/rankings/useRankingsData';
import { useTeamRankings } from '@/hooks/useTeamRankings';
import { useWeeklyPowerScoreTrends } from '@/hooks/useWeeklyPowerScoreTrends';

const makeRanking = (id: string, power: number, wins = 3, losses = 1, div = 'Div A') =>
  ({
    teamId: id,
    teamName: `Team ${id}`,
    powerScore: power,
    wins,
    losses,
    winPercentage: wins / (wins + losses),
    sos: 0.5,
    streak: 'W2',
    divisionName: div,
    logoUrl: null,
  }) as unknown as Ranking;

let nextId = 0;
/** 'a c a': two teams and the winner. No third word: a tie. */
const match = (text: string, rest = {}) => {
  const [team1Id, team2Id, winnerId] = text.split(' ');
  nextId += 1;
  return { id: `m${nextId}`, iscompleted: true, team1Id, team2Id, winnerId, ...rest };
};
const setMatches = (latestMatches: unknown) =>
  (useRankingsData as ReturnType<typeof vi.fn>).mockReturnValue({ latestMatches });

describe('useLeagueInsights', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setMatches([]);
    (useWeeklyPowerScoreTrends as ReturnType<typeof vi.fn>).mockReturnValue({
      data: undefined,
      isLoading: false,
    });
  });

  it('returns isLoading=true when any sub-hook is loading', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [],
      isLoading: true,
    });
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.isLoading).toBe(true);
  });

  it('returns nulls/empty when rankings is empty', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [],
      isLoading: false,
    });
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.overview).toBeNull();
    expect(result.current.parity).toBeNull();
    expect(result.current.divisionStrength).toEqual([]);
    expect(result.current.topPerformers).toEqual([]);
  });

  describe('decided matches', () => {
    const decided = (rankings: Ranking[], matches: unknown) => {
      setMatches(matches);
      (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({ rankings, isLoading: false });
      return renderHook(() => useLeagueInsights()).result.current;
    };
    const winners = [makeRanking('a', 60, 1, 0), makeRanking('b', 55, 1, 0)];

    it('counts a match against a team that dropped out, and never names it', () => {
      const insights = decided(winners, [match('a c a'), match('b c b')]);
      expect(insights.overview?.decidedMatches).toBe(2);
      expect(insights.overview?.totalTeams).toBe(2);
      // The rated teams are still the ones in the list.
      expect(insights.parity?.ratedTeams).toBe(2);
      expect(JSON.stringify(insights)).not.toMatch(/"c"/u);
    });

    it('counts each match once, with no tie, no bye and no open match', () => {
      const first = match('a c a');
      const insights = decided(winners, [
        first,
        { ...first },
        match('b c b'),
        match('a b'),
        match('a'),
        match('a b a', { iscompleted: false }),
        match('a b x'),
      ]);
      expect(insights.overview?.decidedMatches).toBe(2);
    });

    it.each([
      ['is missing a result', [match('a c a')]],
      ['did not load', undefined],
    ])('gives no total when the match list %s', (_name, matches) => {
      expect(decided(winners, matches).overview).toMatchObject({
        decidedMatches: null,
        totalTeams: 2,
      });
    });
  });

  it('computes overview from active teams', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [
        makeRanking('a', 90, 4, 0),
        makeRanking('b', 70, 3, 1),
        makeRanking('c', 50, 2, 2),
      ],
      isLoading: false,
    });
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.overview).not.toBeNull();
    expect(result.current.overview?.totalTeams).toBe(3);
  });

  it('computes divisionStrength grouped by division', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [
        makeRanking('a', 90, 3, 1, 'Div A'),
        makeRanking('b', 70, 3, 1, 'Div A'),
        makeRanking('c', 50, 3, 1, 'Div B'),
      ],
      isLoading: false,
    });
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.divisionStrength).toHaveLength(2);
    const divA = result.current.divisionStrength.find((d) => d.division === 'Div A');
    expect(divA?.teamCount).toBe(2);
  });

  it('computes parity metrics', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [makeRanking('a', 100, 3, 1), makeRanking('b', 50, 3, 1)],
      isLoading: false,
    });
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.parity).not.toBeNull();
    expect(result.current.parity?.topBottomGap).toBe(50);
  });

  // Opening week: four teams have played, 32 are registered.
  it('counts the close teams among the rated ones, not among everybody', () => {
    const unrated = Array.from({ length: 28 }, (_, index) => ({
      ...makeRanking(`n${index}`, 0, 0, 0),
      powerScore: null,
    }));
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [
        makeRanking('a', 55, 2, 0),
        makeRanking('b', 52, 1, 1),
        makeRanking('c', 48, 1, 1),
        makeRanking('d', 45, 0, 2),
        ...unrated,
      ],
      isLoading: false,
    });
    setMatches([match('a b a'), match('a c a'), match('b d b'), match('c d c')]);
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.parity).toMatchObject({ closeTeams: 4, ratedTeams: 4 });
    expect(result.current.overview).toMatchObject({ totalTeams: 32, decidedMatches: 4 });
  });

  it('includes riser in topPerformers when trend data present', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [makeRanking('a', 90, 3, 1)],
      isLoading: false,
    });
    (useWeeklyPowerScoreTrends as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce({
        data: { trends: [{ teamId: 'a', teamName: 'Team a', delta: 5.5, logoUrl: null }] },
        isLoading: false,
      })
      .mockReturnValueOnce({
        data: undefined,
        isLoading: false,
      });
    const { result } = renderHook(() => useLeagueInsights());
    const mostImproved = result.current.topPerformers.find((p) => p.category === 'Most Improved');
    expect(mostImproved).toBeDefined();
    expect(mostImproved?.value).toBe('+5.5');
  });

  it('does not include a negative-delta riser as Most Improved', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [makeRanking('a', 90, 3, 1)],
      isLoading: false,
    });
    (useWeeklyPowerScoreTrends as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce({
        data: { trends: [{ teamId: 'a', teamName: 'Team a', delta: -0.3, logoUrl: null }] },
        isLoading: false,
      })
      .mockReturnValueOnce({
        data: undefined,
        isLoading: false,
      });
    const { result } = renderHook(() => useLeagueInsights());
    const mostImproved = result.current.topPerformers.find((p) => p.category === 'Most Improved');
    expect(mostImproved).toBeUndefined();
  });

  it('propagates a rankings fetch error', () => {
    const rankingsError = new Error('rankings down');
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [],
      isLoading: false,
      error: rankingsError,
      refetch: vi.fn(),
    });
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.error).toBe(rankingsError);
  });

  it('propagates a trends fetch error', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    const trendsError = new Error('trends down');
    (useWeeklyPowerScoreTrends as ReturnType<typeof vi.fn>).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: trendsError,
      refetch: vi.fn(),
    });
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.error).toBe(trendsError);
  });

  it('refetch triggers rankings and both trend queries', () => {
    const refetchRankings = vi.fn(() => Promise.resolve());
    const refetchTrends = vi.fn();
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [],
      isLoading: false,
      error: null,
      refetch: refetchRankings,
    });
    (useWeeklyPowerScoreTrends as ReturnType<typeof vi.fn>).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
      refetch: refetchTrends,
    });
    const { result } = renderHook(() => useLeagueInsights());
    result.current.refetch();
    expect(refetchRankings).toHaveBeenCalledTimes(1);
    // Two trend queries (risers + fallers) share the mocked refetch.
    expect(refetchTrends).toHaveBeenCalledTimes(2);
  });
});

describe("useLeagueInsights pins today's behaviour", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useWeeklyPowerScoreTrends as ReturnType<typeof vi.fn>).mockReturnValue({
      data: undefined,
      isLoading: false,
    });
  });

  it('returns nulls/empty when no team has both a played match and a power score', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [
        // Not played yet.
        makeRanking('a', 80, 0, 0),
        // Played, but no power score computed yet.
        { ...makeRanking('b', 0, 3, 1), powerScore: null } as unknown as Ranking,
      ],
      isLoading: false,
    });
    const { result } = renderHook(() => useLeagueInsights());
    expect(result.current.overview).toBeNull();
    expect(result.current.parity).toBeNull();
    expect(result.current.divisionStrength).toEqual([]);
    expect(result.current.topPerformers).toEqual([]);
  });

  it('lists the first faller from the "down" trend as Biggest Drop', () => {
    (useTeamRankings as ReturnType<typeof vi.fn>).mockReturnValue({
      rankings: [makeRanking('a', 90, 3, 1), makeRanking('b', 60, 1, 3)],
      isLoading: false,
    });
    (useWeeklyPowerScoreTrends as ReturnType<typeof vi.fn>).mockImplementation(
      (direction: string) => ({
        data:
          direction === 'down'
            ? { trends: [{ teamId: 'b', teamName: 'Team b', delta: -3.2, logoUrl: null }] }
            : undefined,
        isLoading: false,
      })
    );
    const { result } = renderHook(() => useLeagueInsights());
    const biggestDrop = result.current.topPerformers.find((p) => p.category === 'Biggest Drop');
    expect(biggestDrop).toEqual({
      category: 'Biggest Drop',
      teamName: 'Team b',
      teamId: 'b',
      logoUrl: null,
      value: '-3.2',
      description: 'Power score change this week',
    });
  });
});
