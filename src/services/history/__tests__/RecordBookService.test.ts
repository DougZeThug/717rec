import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

type Result = { data: unknown; error: unknown };

// Every call made on the query builder, per table: [method, args].
const calls = new Map<string, Array<[string, unknown[]]>>();
let pages: Record<string, Result[]> = {};

const builderFor = (table: string) => {
  const log = (method: string, args: unknown[]) => {
    const list = calls.get(table) ?? [];
    list.push([method, args]);
    calls.set(table, list);
  };
  const next = (): Result => pages[table]?.shift() ?? { data: [], error: null };
  // Lazy thenable: a page is taken only when the chain is awaited (seasons,
  // teams, brackets) or ranged (the paged reads).
  const chain = (): object => {
    // A builder method: log the call, then hand back the chain.
    const chained =
      (method: string) =>
      (...args: unknown[]) => {
        log(method, args);
        return chain();
      };
    return {
      then: (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve(next()).then(resolve, reject),
      select: chained('select'),
      eq: chained('eq'),
      not: chained('not'),
      in: chained('in'),
      order: chained('order'),
      range: (...args: unknown[]) => {
        log('range', args);
        return Promise.resolve(next());
      },
    };
  };
  return chain();
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => builderFor(table) },
}));

import { fetchRecordBookSource, fetchSeasonResults } from '../RecordBookService';

const ok = (data: unknown[]): Result => ({ data, error: null });

const selectOf = (table: string): string =>
  String(calls.get(table)?.find(([method]) => method === 'select')?.[1][0]);

const ordersOf = (table: string): unknown[] =>
  (calls.get(table) ?? []).filter(([method]) => method === 'order').map(([, args]) => args[0]);

describe('fetchRecordBookSource', () => {
  beforeEach(() => {
    calls.clear();
    pages = {};
  });

  it('reads only the columns the records need, never metadata, players or admin fields', async () => {
    await fetchRecordBookSource();

    expect(selectOf('seasons')).toBe('id, name, start_date, end_date, is_active, playoffs_active');
    expect(selectOf('teams')).toBe('id, name, logo_url, image_url');
    expect(selectOf('brackets')).toBe('id, season_id, format');
    expect(selectOf('team_season_stats')).toBe(
      'team_id, season_id, champion, runner_up, playoff_rank, power_score, match_wins, match_losses, division_name, game_wins, game_losses'
    );
    const matchColumns =
      'id, season_id, date, team1_id, team2_id, winner_id, team1_game_wins, team2_game_wins';
    expect(selectOf('matches')).toBe(matchColumns);
    expect(selectOf('matches_archive')).toBe(matchColumns);
    expect(selectOf('playoff_matches')).toBe(
      'id, bracket_id, round, position, match_type, team1_id, team2_id, winner_id, team1_score, team2_score'
    );
    for (const table of calls.keys()) {
      expect(selectOf(table)).not.toMatch(/metadata|players|published_by|created_by|note|\*/);
    }
  });

  it('pages the many-row tables in a unique order, completed matches only', async () => {
    await fetchRecordBookSource();

    expect(ordersOf('team_season_stats')).toEqual(['season_id', 'team_id']);
    expect(ordersOf('matches')).toEqual(['id']);
    // Two windows go out together for the archive, each in the same order.
    expect(ordersOf('matches_archive')).toEqual(['id', 'id']);
    expect(ordersOf('playoff_matches')).toEqual(['id']);
    expect(calls.get('matches')).toContainEqual(['eq', ['iscompleted', true]]);
    expect(calls.get('matches_archive')).toContainEqual(['eq', ['iscompleted', true]]);
    expect(calls.get('playoff_matches')).toContainEqual(['not', ['winner_id', 'is', null]]);
  });

  it('reads past 1,000 archived matches and maps every row', async () => {
    const full = Array.from({ length: 1000 }, (_, index) => ({
      id: `m${String(index).padStart(4, '0')}`,
      season_id: 's1',
      date: '2026-01-01T19:00:00Z',
      team1_id: 'a',
      team2_id: 'b',
      winner_id: 'a',
      team1_game_wins: 2,
      team2_game_wins: 0,
    }));
    pages = {
      matches_archive: [
        ok(full),
        ok([{ ...full[0], id: 'm1000', winner_id: null }]), // a tie is kept: the maths skips it
      ],
      seasons: [
        ok([
          {
            id: 's1',
            name: 'Fall 2026',
            start_date: '2026-09-01',
            end_date: null,
            is_active: null,
            playoffs_active: null,
          },
        ]),
      ],
      team_season_stats: [
        ok([
          {
            team_id: 'a',
            season_id: 's1',
            champion: null,
            power_score: 0.5,
            match_wins: 3,
            match_losses: 1,
            division_name: 'Competitive',
            game_wins: 6,
            game_losses: 3,
          },
        ]),
      ],
    };

    const source = await fetchRecordBookSource();

    expect(source.regularMatches).toHaveLength(1001);
    expect(source.regularMatches[1000]).toEqual({
      id: 'm1000',
      seasonId: 's1',
      date: '2026-01-01T19:00:00Z',
      team1Id: 'a',
      team2Id: 'b',
      winnerId: null,
      isLevel: false,
      games: [2, 0],
    });
    expect(calls.get('matches_archive')).toContainEqual(['range', [1000, 1999]]);
    // A null flag reads as "no": not active, not champion.
    expect(source.seasons[0].isActive).toBe(false);
    expect(source.seasons[0].playoffsActive).toBe(false);
    expect(source.seasonStats[0]).toEqual({
      teamId: 'a',
      seasonId: 's1',
      champion: false,
      runnerUp: false,
      powerScore: 0.5,
      matchWins: 3,
      matchLosses: 1,
      divisionName: 'Competitive',
      gameWins: 6,
      gameLosses: 3,
    });
  });

  it('counts a match in both tables once, and the current row wins', async () => {
    const row = (id: string, winner_id: string | null) => ({
      id,
      season_id: 's1',
      date: '2026-10-16T00:30:00Z',
      team1_id: 'a',
      team2_id: 'b',
      winner_id,
    });
    pages = {
      // Corrected to a tie after the copy to the archive.
      matches: [ok([row('m1', null)])],
      // m2 and m3: two real matches of the same teams at the same time.
      matches_archive: [ok([row('m1', 'a'), row('m2', 'a'), row('m3', 'a')])],
    };

    const { regularMatches } = await fetchRecordBookSource();

    expect(regularMatches.map(({ id, winnerId }) => [id, winnerId])).toEqual([
      ['m1', null],
      ['m2', 'a'],
      ['m3', 'a'],
    ]);
  });

  it('tells a tie with level games from a score that is missing', async () => {
    const row = (id: string, team1_game_wins: number | null, team2_game_wins: number | null) => ({
      id,
      season_id: 's1',
      date: '2026-10-16T00:30:00Z',
      team1_id: 'a',
      team2_id: 'b',
      winner_id: null,
      team1_game_wins,
      team2_game_wins,
    });
    pages = {
      matches: [ok([row('tie', 1, 1), row('nil-nil', 0, 0), row('missing', null, null)])],
      matches_archive: [ok([row('uneven', 2, 1), row('half', 1, null)])],
    };

    const { regularMatches } = await fetchRecordBookSource();

    expect(regularMatches.filter(({ isLevel }) => isLevel).map(({ id }) => id)).toEqual(['tie']);
  });

  it('asks for the first two archived-match pages together, not one after the other', async () => {
    // An empty first page ends a one-at-a-time walk after one read, so two
    // reads here mean both windows went out in the same round.
    await fetchRecordBookSource();

    const archiveRanges = (calls.get('matches_archive') ?? [])
      .filter(([method]) => method === 'range')
      .map(([, args]) => args);
    expect(archiveRanges).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it('maps teams, brackets and decided playoff matches', async () => {
    pages = {
      teams: [
        ok([
          { id: 'a', name: 'Bag Dads', logo_url: null, image_url: 'a.png' },
          { id: 'b', name: 'Bag Moms', logo_url: 'b-logo.png', image_url: 'b.png' },
          { id: 'c', name: 'No Mark', logo_url: '', image_url: null },
        ]),
      ],
      brackets: [ok([{ id: 'b1', season_id: 's1', format: 'Double Elimination' }])],
      playoff_matches: [
        ok([
          {
            id: 'p1',
            bracket_id: 'b1',
            round: 3,
            position: 1,
            match_type: 'grand_final',
            team1_id: 'a',
            team2_id: 'c',
            winner_id: 'a',
            team1_score: 2,
            team2_score: 1,
          },
        ]),
      ],
    };

    const source = await fetchRecordBookSource();

    // The mark: logo_url first, then image_url, else none.
    expect(source.teams).toEqual([
      { id: 'a', name: 'Bag Dads', logoUrl: 'a.png' },
      { id: 'b', name: 'Bag Moms', logoUrl: 'b-logo.png' },
      { id: 'c', name: 'No Mark', logoUrl: null },
    ]);
    expect(source.brackets).toEqual([{ id: 'b1', seasonId: 's1', format: 'Double Elimination' }]);
    expect(source.playoffMatches).toEqual([
      {
        id: 'p1',
        bracketId: 'b1',
        round: 3,
        position: 1,
        matchType: 'grand_final',
        team1Id: 'a',
        team2Id: 'c',
        winnerId: 'a',
        games: [2, 1],
      },
    ]);
  });

  it('reads a null list from seasons, teams or brackets as no rows', async () => {
    pages = {
      seasons: [{ data: null, error: null }],
      teams: [{ data: null, error: null }],
      brackets: [{ data: null, error: null }],
    };

    const source = await fetchRecordBookSource();

    expect(source.seasons).toEqual([]);
    expect(source.teams).toEqual([]);
    expect(source.brackets).toEqual([]);
  });

  it('throws instead of returning a partial book when a read fails', async () => {
    pages = { brackets: [{ data: null, error: { message: 'boom', code: '500' } }] };

    await expect(fetchRecordBookSource()).rejects.toBeInstanceOf(DatabaseError);
  });

  it('names the seasons read when it fails', async () => {
    pages = { seasons: [{ data: null, error: { message: 'boom', code: '500' } }] };

    await expect(fetchRecordBookSource()).rejects.toThrow(
      'Failed to fetch seasons for the record book: boom'
    );
  });

  it('names the teams read when it fails', async () => {
    pages = { teams: [{ data: null, error: { message: 'boom', code: '500' } }] };

    await expect(fetchRecordBookSource()).rejects.toThrow(
      'Failed to fetch teams for the record book: boom'
    );
  });

  it('throws when a later page of a paged read fails', async () => {
    const full = Array.from({ length: 1000 }, (_, index) => ({ id: `p${index}` }));
    pages = {
      playoff_matches: [ok(full), { data: null, error: { message: 'timeout', code: '57014' } }],
    };

    await expect(fetchRecordBookSource()).rejects.toBeInstanceOf(DatabaseError);
  });
});

describe('fetchSeasonResults', () => {
  beforeEach(() => {
    calls.clear();
    pages = {};
  });

  it('reads the finished results of the asked seasons only, in both match tables', async () => {
    const match = {
      season_id: 's1',
      date: '2026-10-08T23:00:00Z',
      team1_id: 'a',
      team2_id: 'b',
      winner_id: 'a',
      team1_game_wins: 2,
      team2_game_wins: 1,
    };
    pages = {
      matches: [
        ok([{ ...match, id: 'm1', winner_id: 'b', team1_game_wins: 0, team2_game_wins: 2 }]),
      ],
      matches_archive: [
        ok([
          { ...match, id: 'm1' },
          { ...match, id: 'm2' },
        ]),
      ],
      playoff_matches: [
        ok([
          {
            id: 'p1',
            bracket_id: 'br',
            round: 1,
            position: 1,
            match_type: 'finals',
            team1_id: 'a',
            team2_id: 'b',
            winner_id: 'b',
            team1_score: 1,
            team2_score: 2,
            brackets: { id: 'br', season_id: 's1', format: 'Double Elimination' },
          },
        ]),
      ],
    };
    const results = await fetchSeasonResults(['s1', 's2']);

    // The match in both tables counts once, as the last correction left it.
    expect(results.regularMatches).toMatchObject([
      { id: 'm1', winnerId: 'b', games: [0, 2] },
      { id: 'm2', winnerId: 'a', games: [2, 1] },
    ]);
    expect(results.playoffMatches).toMatchObject([
      { id: 'p1', bracketId: 'br', winnerId: 'b', games: [1, 2] },
    ]);
    expect(results.brackets).toEqual([{ id: 'br', seasonId: 's1', format: 'Double Elimination' }]);

    for (const table of ['matches', 'matches_archive']) {
      expect(calls.get(table)).toContainEqual(['in', ['season_id', ['s1', 's2']]]);
      expect(calls.get(table)).toContainEqual(['eq', ['iscompleted', true]]);
      expect(ordersOf(table)).toEqual(['id']);
    }
    expect(calls.get('playoff_matches')).toContainEqual([
      'in',
      ['brackets.season_id', ['s1', 's2']],
    ]);
    expect(calls.get('playoff_matches')).toContainEqual(['not', ['winner_id', 'is', null]]);
    for (const table of calls.keys()) expect(selectOf(table)).not.toMatch(/metadata|players|\*/);
  });

  it('reads nothing for no season', async () => {
    expect(await fetchSeasonResults([])).toEqual({
      brackets: [],
      regularMatches: [],
      playoffMatches: [],
    });
    expect(calls.size).toBe(0);
  });

  it.each(['matches', 'matches_archive', 'playoff_matches'])(
    'throws when the read of %s fails: half the results check nothing',
    async (table) => {
      pages = { [table]: [{ data: null, error: { message: 'down', code: '500' } }] };
      await expect(fetchSeasonResults(['s1'])).rejects.toThrow(DatabaseError);
    }
  );
});
