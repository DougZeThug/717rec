import { describe, expect, it } from 'vitest';

import type { TeamBadgeEvent } from '@/types/badges';
import type { SeasonBreakdown } from '@/types/teamAdvancedStats';
import type { SeasonPowerScoreData } from '@/types/teamCareerPowerScore';
import type { PlayoffFinish } from '@/utils/career/types';

import { withoutDeniedFinish, withoutDeniedPlace, withoutDeniedSeals } from '../deniedSeason';

const denied = (...seasons: string[]): ReadonlySet<string> => new Set(seasons);
const PLACE = { playoffRank: 1, isChampion: true, isRunnerUp: false, isTop3: true };

describe('withoutDeniedPlace', () => {
  it('takes the place from the denied season only', () => {
    const fall = { ...PLACE, seasonId: 'fall', isPlaceUnderReview: false } as SeasonBreakdown;
    expect(withoutDeniedPlace(fall, denied('fall'))).toEqual({
      seasonId: 'fall',
      playoffRank: null,
      isChampion: false,
      isRunnerUp: false,
      isTop3: false,
      isPlaceUnderReview: true,
    });
    expect(withoutDeniedPlace(fall, denied('spring'))).toBe(fall);
    expect(withoutDeniedPlace(fall, denied())).toBe(fall);
  });

  it('gives the chart row no field that it does not have', () => {
    const point = { ...PLACE, seasonId: 'fall', powerScore: 71 } as SeasonPowerScoreData;
    expect(withoutDeniedPlace(point, denied('fall'))).toMatchObject({
      powerScore: 71,
      isChampion: false,
    });
    expect(withoutDeniedPlace(point, denied('fall'))).not.toHaveProperty('isPlaceUnderReview');
  });
});

describe('withoutDeniedFinish', () => {
  const finish = (season_id: string, row: Partial<PlayoffFinish>): PlayoffFinish => ({
    rank: 1,
    season_name: season_id,
    division_name: 'Recreational',
    season_id,
    champion: false,
    runner_up: false,
    ...row,
  });
  const totals = {
    championships: 2,
    runner_ups: 1,
    playoff_finishes: [
      finish('fall', { champion: true }),
      finish('summer', { champion: true }),
      finish('spring', { rank: 2, runner_up: true }),
    ],
  };

  it('counts the other titles, and leaves the stored totals alone', () => {
    const held = withoutDeniedFinish(totals, denied('fall'));
    expect(held).toMatchObject({ championships: 1, runnerUps: 1 });
    expect(held.finishes.map(({ rank, champion }) => [rank, champion])).toEqual([
      [null, false],
      [1, true],
      [2, false],
    ]);
    expect(withoutDeniedFinish(totals, denied('spring'))).toMatchObject({
      championships: 2,
      runnerUps: 0,
    });
    expect(totals.playoff_finishes[0].champion).toBe(true);
  });

  it('changes nothing without a denied season, also for a finish with no season', () => {
    const old = { ...totals, playoff_finishes: [finish('x', { champion: true, season_id: null })] };
    expect(withoutDeniedFinish(old, denied())).toEqual({
      championships: 2,
      runnerUps: 1,
      finishes: old.playoff_finishes,
    });
  });
});

describe('withoutDeniedSeals', () => {
  it('drops the seal of that season and keeps every other badge', () => {
    const badges = [
      { id: 'a', season_id: 'fall', badge_type: 'recreational_champion' },
      { id: 'b', season_id: 'summer', badge_type: 'recreational_champion' },
      { id: 'c', season_id: 'fall', badge_type: 'perfect_season' },
      { id: 'd', season_id: null, badge_type: 'recreational_runner_up' },
    ] as unknown as TeamBadgeEvent[];
    expect(withoutDeniedSeals(badges, denied('fall')).map(({ id }) => id)).toEqual(['b', 'c', 'd']);
    expect(withoutDeniedSeals(badges, denied())).toEqual(badges);
    const both = withoutDeniedSeals(badges, denied('fall', 'summer'));
    expect(both.map(({ id }) => id)).toEqual(['c', 'd']);
  });
});
