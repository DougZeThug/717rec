import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError, ValidationError } from '@/types/errors';

const calls: Array<[string, ...unknown[]]> = [];
let answer: { data: unknown; error: unknown };

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      calls.push(['from', table]);
      const chain: Record<string, unknown> = {
        then: (done: (value: unknown) => unknown) => Promise.resolve(answer).then(done),
      };
      for (const name of ['select', 'eq', 'gte', 'lt', 'order']) {
        chain[name] = (...args: unknown[]) => {
          calls.push([name, ...args]);
          return chain;
        };
      }
      return chain;
    },
  },
}));

import { fetchSeasonNight } from '../SeasonNightService';

const SEASON = '02572002-9c31-467c-99db-bd3bbf2cdf7c';

describe('fetchSeasonNight', () => {
  beforeEach(() => {
    calls.length = 0;
    answer = { data: [{ id: 'm1' }], error: null };
  });

  it('reads the finished matches from midnight to midnight in league time', async () => {
    await expect(fetchSeasonNight(SEASON, '2026-10-15')).resolves.toEqual([{ id: 'm1' }]);
    expect(calls).toEqual([
      ['from', 'matches_archive'],
      ['select', 'id, date, team1_id, team2_id, winner_id, team1_game_wins, team2_game_wins'],
      ['eq', 'season_id', SEASON],
      ['eq', 'iscompleted', true],
      ['gte', 'date', '2026-10-15T04:00:00.000Z'],
      ['lt', 'date', '2026-10-16T04:00:00.000Z'],
      ['order', 'date', { ascending: true }],
      ['order', 'id', { ascending: true }],
    ]);
  });

  it('follows winter time, over the end of a month', async () => {
    await fetchSeasonNight(SEASON, '2026-12-31');
    expect(calls).toContainEqual(['gte', 'date', '2026-12-31T05:00:00.000Z']);
    expect(calls).toContainEqual(['lt', 'date', '2027-01-01T05:00:00.000Z']);
  });

  it('reads no rows as an empty night, and throws on a failed read', async () => {
    answer = { data: null, error: null };
    await expect(fetchSeasonNight(SEASON, '2026-11-12')).resolves.toEqual([]);
    answer = { data: null, error: { message: 'down' } };
    await expect(fetchSeasonNight(SEASON, '2026-11-12')).rejects.toBeInstanceOf(DatabaseError);
  });

  it('asks nothing for an address with a broken season id', async () => {
    await expect(fetchSeasonNight('s1', '2026-10-15')).rejects.toBeInstanceOf(ValidationError);
    expect(calls).toEqual([]);
  });
});
