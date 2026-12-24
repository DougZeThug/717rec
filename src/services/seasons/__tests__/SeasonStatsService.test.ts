import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));
vi.mock('@/utils/logger', () => ({ errorLog: vi.fn(), warnLog: vi.fn(), dbLog: vi.fn() }));

import { SeasonStatsService } from '../SeasonStatsService';

const dbError = { message: 'nope', code: '42P01', details: null, hint: null };

/** A query that answers with `result` after any chain of filters. */
const query = (result: { data: unknown; error: unknown }) => {
  const chain: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const method of ['select', 'eq', 'not', 'order']) chain[method] = () => chain;
  return chain;
};

const row = (team_id: string, playoff_rank: number | null, is_archived = true) => ({
  team_id,
  season_id: 's1',
  match_wins: 1,
  match_losses: 1,
  game_wins: 2,
  game_losses: 2,
  sos: null,
  power_score: null,
  champion: false,
  runner_up: false,
  division_name: 'Competitive',
  playoff_rank,
  teams: { name: `Team ${team_id}`, logo_url: null, image_url: null },
  seasons: { is_archived },
});

const match = (winner_id: string, loser_id: string | null) => ({
  bracket_id: 'b1',
  winner_id,
  loser_id,
  team1_id: winner_id,
  team2_id: loser_id,
});

const setup = (rows: unknown[], matches: { data: unknown; error: unknown }) =>
  mockFrom.mockImplementation((table: string) =>
    query(table === 'team_season_stats' ? { data: rows, error: null } : matches)
  );

describe('SeasonStatsService.fetchSeasonStatsForAccordion', () => {
  beforeEach(() => vi.clearAllMocks());

  it('gives the playoff record to a team that played but has no place, and only to that team', async () => {
    setup([row('a', 1), row('b', null), row('c', null)], {
      data: [match('a', 'b'), match('b', 'x'), match('c', null)],
      error: null,
    });

    const result = await SeasonStatsService.fetchSeasonStatsForAccordion('s1');

    expect(result.map((r) => [r.team_id, r.unplaced_playoff_record])).toEqual([
      ['a', null],
      ['b', { wins: 1, losses: 1 }],
      // Only a bye: it never played.
      ['c', null],
    ]);
  });

  it.each([
    { label: 'every team has a place', rows: [row('a', 1), row('b', 2)] },
    { label: 'the season is not closed', rows: [row('a', null, false)] },
  ])('does not read the matches when $label', async ({ rows }) => {
    setup(rows, { data: [match('a', 'b')], error: null });
    const result = await SeasonStatsService.fetchSeasonStatsForAccordion('s1');
    expect(result.every((r) => r.unplaced_playoff_record === null)).toBe(true);
    expect(mockFrom).toHaveBeenCalledTimes(1);
  });

  it('throws when the matches cannot be read', async () => {
    setup([row('a', null)], { data: null, error: dbError });
    await expect(SeasonStatsService.fetchSeasonStatsForAccordion('s1')).rejects.toThrow(
      DatabaseError
    );
  });
});
