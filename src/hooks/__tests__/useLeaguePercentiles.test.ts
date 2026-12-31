import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CareerRanking } from '@/types/career';

const mockUseCareerRankings = vi.fn();

vi.mock('@/hooks/useCareerRankings', () => ({
  useCareerRankings: () => mockUseCareerRankings(),
}));

import { useLeaguePercentiles } from '../useLeaguePercentiles';

const careerTeam = (overrides: Partial<CareerRanking>): CareerRanking =>
  ({
    teamId: 'team-1',
    teamName: 'Team One',
    careerMatchWins: 5,
    careerMatchLosses: 5,
    careerWinPercentage: 0.5,
    careerGameWinPercentage: 0.5,
    careerPowerScore: 50,
    careerSos: 0.5,
    careerSweepRate: 0.2,
    championships: 0,
    careerPlayoffWins: 2,
    careerPlayoffLosses: 2,
    careerPlayoffWinPercentage: 0.5,
    ...overrides,
  }) as CareerRanking;

/** A team that has never played: scored 0 across the board, not "no score". */
const neverPlayed = (teamId: string) =>
  careerTeam({
    teamId,
    careerMatchWins: 0,
    careerMatchLosses: 0,
    careerWinPercentage: 0,
    careerGameWinPercentage: 0,
    careerPowerScore: 0,
    careerSos: 0.5,
    careerSweepRate: 0,
    careerPlayoffWins: 0,
    careerPlayoffLosses: 0,
    careerPlayoffWinPercentage: 0,
  });

const percentilesFor = (data: CareerRanking[], teamId: string) => {
  mockUseCareerRankings.mockReturnValue({ data, isLoading: false });
  return renderHook(() => useLeaguePercentiles()).result.current.getTeamPercentiles(teamId);
};

describe('useLeaguePercentiles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseCareerRankings.mockReturnValue({ data: [], isLoading: false });
  });

  it('returns null for a team the league does not know', () => {
    expect(percentilesFor([careerTeam({ teamId: 'a' })], 'nobody')).toBeNull();
  });

  it('ranks a team against the rest of the league', () => {
    const league = [
      careerTeam({ teamId: 'top', careerPowerScore: 90 }),
      careerTeam({ teamId: 'mid', careerPowerScore: 50 }),
      careerTeam({ teamId: 'low', careerPowerScore: 10 }),
    ];

    expect(percentilesFor(league, 'top')?.powerScore.percentile).toBe(100);
    expect(percentilesFor(league, 'low')?.powerScore.percentile).toBe(0);
  });

  // The same defect the report card was fixed for, in the hook behind the team
  // page's career statistics and the Compare page. A team that has never played
  // is scored 0, so it used to enter every list at the floor and lift each real
  // team's percentile above what it earned.
  it('does not let a team that has never played lift a real percentile', () => {
    const played = [
      careerTeam({ teamId: 'top', careerPowerScore: 90, careerWinPercentage: 0.9 }),
      careerTeam({ teamId: 'mid', careerPowerScore: 50, careerWinPercentage: 0.5 }),
      careerTeam({ teamId: 'low', careerPowerScore: 10, careerWinPercentage: 0.1 }),
    ];
    const withNewcomers = [...played, neverPlayed('new-1'), neverPlayed('new-2')];

    for (const teamId of ['top', 'mid', 'low']) {
      expect(percentilesFor(withNewcomers, teamId)).toEqual(percentilesFor(played, teamId));
    }
    // Bottom of three teams that played is still the bottom, not a third of the way up.
    expect(percentilesFor(withNewcomers, 'low')?.powerScore.percentile).toBe(0);
  });

  it('reports a team that has never played as unmeasured rather than last', () => {
    const league = [careerTeam({ teamId: 'played' }), neverPlayed('newcomer')];

    const newcomer = percentilesFor(league, 'newcomer');

    expect(newcomer).not.toBeNull();
    expect(newcomer?.powerScore).toEqual({ value: 0, percentile: 0, rank: 0, total: 0 });
    expect(newcomer?.winPercentage.total).toBe(0);
  });

  it('still ranks a team whose career is nothing but losses', () => {
    const league = [
      careerTeam({
        teamId: 'winner',
        careerWinPercentage: 1,
        careerMatchWins: 6,
        careerMatchLosses: 0,
      }),
      careerTeam({
        teamId: 'loser',
        careerWinPercentage: 0,
        careerMatchWins: 0,
        careerMatchLosses: 6,
      }),
    ];

    // It played, so it is ranked — total counts both teams.
    expect(percentilesFor(league, 'loser')?.winPercentage.total).toBe(2);
  });

  // Playoffs were already counted this way; the change must not disturb it.
  it('leaves a team with no playoff match out of the playoff ranking only', () => {
    const league = [
      careerTeam({ teamId: 'deep-run', careerPlayoffWins: 5, careerPlayoffLosses: 1 }),
      careerTeam({
        teamId: 'no-playoffs',
        careerPlayoffWins: 0,
        careerPlayoffLosses: 0,
        careerPlayoffWinPercentage: 0,
      }),
    ];

    const noPlayoffs = percentilesFor(league, 'no-playoffs');

    expect(noPlayoffs?.playoffWinPercentage).toEqual({
      value: 0,
      percentile: 0,
      rank: 0,
      total: 0,
    });
    // Ranked on everything else, because it did play league matches.
    expect(noPlayoffs?.powerScore.total).toBe(2);
  });

  // Compare shows a sweep-rate badge, so the rate has to be ranked like the
  // rest. It was the one career row with no percentile behind it.
  it('ranks career sweep rate against the teams that have played', () => {
    const league = [
      careerTeam({ teamId: 'a', careerSweepRate: 0.9 }),
      careerTeam({ teamId: 'b', careerSweepRate: 0.5 }),
      careerTeam({ teamId: 'c', careerSweepRate: 0.1 }),
    ];

    expect(percentilesFor(league, 'a')?.sweepRate).toEqual({
      value: 0.9,
      percentile: 100,
      rank: 1,
      total: 3,
    });
    expect(percentilesFor(league, 'c')?.sweepRate.rank).toBe(3);
  });

  it('leaves sweep rate unmeasured for a team that has never played', () => {
    const league = [careerTeam({ teamId: 'a' }), neverPlayed('new-team')];

    expect(percentilesFor(league, 'new-team')?.sweepRate).toEqual({
      value: 0,
      percentile: 0,
      rank: 0,
      total: 0,
    });
  });

  // Ranking every team on championships put the whole league on one shared
  // bottom rank, so a team with no title drew a red badge reading "6th of 26"
  // on most comparisons.
  it('leaves championships unmeasured for a team that has never won one', () => {
    const league = [
      careerTeam({ teamId: 'a', championships: 2 }),
      careerTeam({ teamId: 'b', championships: 1 }),
      careerTeam({ teamId: 'c', championships: 0 }),
      careerTeam({ teamId: 'd', championships: 0 }),
    ];

    expect(percentilesFor(league, 'c')?.championships).toEqual({
      value: 0,
      percentile: 0,
      rank: 0,
      total: 0,
    });
  });

  it('ranks championships only against the teams that have won one', () => {
    const league = [
      careerTeam({ teamId: 'a', championships: 2 }),
      careerTeam({ teamId: 'b', championships: 1 }),
      careerTeam({ teamId: 'c', championships: 0 }),
      careerTeam({ teamId: 'd', championships: 0 }),
    ];

    expect(percentilesFor(league, 'a')?.championships).toMatchObject({
      rank: 1,
      total: 2,
      group: 'current teams with a title',
    });
    expect(percentilesFor(league, 'b')?.championships).toMatchObject({ rank: 2, total: 2 });
  });

  it('returns no percentiles at all before the career data arrives', () => {
    mockUseCareerRankings.mockReturnValue({ data: undefined, isLoading: true });
    const { result } = renderHook(() => useLeaguePercentiles());

    expect(result.current.isLoading).toBe(true);
    expect(result.current.getTeamPercentiles('team-1')).toBeNull();
  });
});

describe('useLeaguePercentiles while a corrected result leaves a figure open', () => {
  const held = careerTeam({
    teamId: 'held',
    careerPowerScore: 80,
    inReview: { careerPowerScore: { low: 74, high: 80 } },
  });
  const league = [
    held,
    careerTeam({ teamId: 'top', careerPowerScore: 90 }),
    careerTeam({ teamId: 'near', careerPowerScore: 76 }),
    careerTeam({ teamId: 'low', careerPowerScore: 60 }),
  ];
  const powerRank = (teamId: string) => {
    const { rank, total } = percentilesFor(league, teamId)?.powerScore ?? {};
    return [rank, total];
  };

  it('gives no place to that team, nor to one that it can pass, and moves nobody up', () => {
    expect(powerRank('held')).toEqual([0, 0]);
    expect(powerRank('near')).toEqual([0, 0]);
    expect(powerRank('top')).toEqual([1, 4]);
    expect(powerRank('low')).toEqual([4, 4]);
  });

  it('gives no title rank while nobody can say how many teams have a title', () => {
    const titles = (low: number) => [
      careerTeam({ teamId: 'two', championships: 2 }),
      careerTeam({ teamId: 'three', championships: 3 }),
      careerTeam({
        teamId: 'open',
        championships: low,
        inReview: { championships: { low, high: low + 1 } },
      }),
    ];
    // The open team has its first title or none: "2nd of 2" could be "2nd of 3".
    expect(percentilesFor(titles(0), 'three')?.championships.rank).toBe(0);
    expect(percentilesFor(titles(0), 'three')?.winPercentage.rank).toBe(1);
    // With one sure title it is in the group in any case. Only the team that it can reach
    // has no place.
    expect(percentilesFor(titles(1), 'three')?.championships).toMatchObject({ rank: 1, total: 3 });
    expect(percentilesFor(titles(1), 'two')?.championships.rank).toBe(0);
  });

  it('keeps the places of the other figures', () => {
    expect(percentilesFor(league, 'held')?.winPercentage.rank).toBe(1);
  });
});
