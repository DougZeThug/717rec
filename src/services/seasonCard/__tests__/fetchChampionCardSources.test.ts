import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError, ValidationError } from '@/types/errors';

interface Read {
  table: string;
  calls: Array<[string, unknown[]]>;
}
const reads: Read[] = [];
let tables: Record<string, unknown[]>;
let failing: string | null;

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const read: Read = { table, calls: [] };
      reads.push(read);
      const chain: Record<string, unknown> = {
        then: (done: (value: unknown) => unknown) =>
          Promise.resolve(
            table === failing
              ? { data: null, error: { message: 'down' } }
              : { data: tables[table] ?? [], error: null }
          ).then(done),
      };
      for (const name of ['select', 'eq', 'or', 'not', 'in', 'order']) {
        chain[name] = (...args: unknown[]) => {
          read.calls.push([name, args]);
          return chain;
        };
      }
      return chain;
    },
  },
}));

import { fetchChampionCardSources } from '../fetchChampionCardSources';

const SEASON = '02572002-9c31-467c-99db-bd3bbf2cdf7c';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

const stat = (team_id: string) => ({
  team_id,
  season_id: SEASON,
  match_wins: 1,
  match_losses: 0,
  champion: true,
  runner_up: false,
  playoff_rank: 1,
  division_name: team_id === A ? 'Competitive' : 'Recreational',
  seasons: { name: 'Fall', start_date: '2026-10-01', is_active: false, playoffs_active: false },
});
const final = (id: string, team1_id: string, team2_id: string, season_id = SEASON) => ({
  id,
  bracket_id: `bracket-${id}`,
  round: 1,
  position: 1,
  match_type: 'finals',
  team1_id,
  team2_id,
  winner_id: team1_id,
  team1_score: 2,
  team2_score: 0,
  brackets: { season_id, format: 'Double Elimination', uses_brackets_manager: true },
});

beforeEach(() => {
  reads.length = 0;
  failing = null;
  tables = {
    team_season_stats: [stat(A), stat(B)],
    matches_archive: [
      {
        id: 'm1',
        season_id: SEASON,
        date: '2026-10-02T00:00:00Z',
        team1_id: A,
        team2_id: B,
        winner_id: A,
        team1_game_wins: 2,
        team2_game_wins: 1,
      },
    ],
    playoff_matches: [final('p1', A, C), final('p2', B, C), final('old', A, C, 'last-year')],
  };
});

describe('fetchChampionCardSources', () => {
  it('gives each champion its own side of one round of reads', async () => {
    const sources = await fetchChampionCardSources(SEASON, [A, B]);
    const told = (id: string) =>
      sources[id].matches.map(({ id: match, result, games }) => [match, result, games]);
    expect(told(A)).toEqual([
      ['m1', 'W', [2, 1]],
      ['p1', 'W', [2, 0]],
    ]);
    expect(told(B)).toEqual([
      ['m1', 'L', [1, 2]],
      ['p2', 'W', [2, 0]],
    ]);
    expect(sources[A].season).toMatchObject({ id: SEASON, divisionName: 'Competitive' });
    expect(sources[A].champions).toEqual({ [A]: 'Competitive', [B]: 'Recreational' });
    // The same reads for two champions as for one, and never a recap.
    expect(reads.map(({ table }) => table).sort()).toEqual([
      'matches',
      'matches_archive',
      'participant',
      'playoff_matches',
      'playoff_matches',
      'playoff_matches',
      'team_season_stats',
      'team_season_stats',
    ]);
  });

  it('calls no team a champion that lost the last final of its bracket', async () => {
    // A corrected final: B still has the champion's flag, but C won. A lost the
    // first of two finals and won the second, so its title stands.
    tables.playoff_matches = [
      { ...final('p1', A, C), bracket_id: 'reset', winner_id: C },
      { ...final('p1b', A, C), bracket_id: 'reset', round: 2 },
      { ...final('p2', B, C), winner_id: C },
    ];
    const sources = await fetchChampionCardSources(SEASON, [A, B]);
    expect(sources[A].champions).toEqual({ [A]: 'Competitive' });
    const finals = reads.find(({ calls }) =>
      calls.some(([, args]) => args[0] === 'match_type')
    ) as Read;
    expect(finals.calls).toEqual(
      expect.arrayContaining([
        ['eq', ['match_type', 'finals']],
        ['eq', ['brackets.season_id', SEASON]],
        ['eq', ['brackets.format', 'Double Elimination']],
        ['not', ['winner_id', 'is', null]],
      ])
    );
    expect(finals.calls.filter(([name]) => name === 'order')).toEqual([
      ['order', ['round']],
      ['order', ['position']],
    ]);
  });

  it('asks for the matches of that season only', async () => {
    await fetchChampionCardSources(SEASON, [A, B]);
    for (const table of ['matches', 'matches_archive']) {
      const { calls } = reads.find((read) => read.table === table) as Read;
      expect(calls).toContainEqual(['eq', ['season_id', SEASON]]);
      expect(calls).toContainEqual(['eq', ['iscompleted', true]]);
    }
  });

  it('reads nothing without a champion, and refuses what is no id', async () => {
    expect(await fetchChampionCardSources(SEASON, [])).toEqual({});
    await expect(fetchChampionCardSources(SEASON, ['x),or('])).rejects.toThrow(ValidationError);
    expect(reads).toEqual([]);
  });

  it.each(['matches_archive', 'playoff_matches', 'participant', 'team_season_stats'])(
    'fails as a whole when %s cannot be read',
    async (table) => {
      failing = table;
      await expect(fetchChampionCardSources(SEASON, [A])).rejects.toThrow(DatabaseError);
    }
  );
});
