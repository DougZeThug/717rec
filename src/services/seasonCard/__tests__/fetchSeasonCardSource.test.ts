import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError, ValidationError } from '@/types/errors';

/** One table read: its name, and every filter it was asked with. */
interface Read {
  table: string;
  calls: Array<[string, unknown[]]>;
}
const reads: Read[] = [];
let answer: (read: Read) => { data: unknown; error?: unknown };

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const read: Read = { table, calls: [] };
      reads.push(read);
      const chain: Record<string, unknown> = {
        then: (done: (value: unknown) => unknown) =>
          Promise.resolve({ error: null, ...answer(read) }).then(done),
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

import { fetchSeasonCardSource, LAST_SEASON } from '../fetchSeasonCardSource';

const US = '11111111-1111-4111-8111-111111111111';
const THEM = '22222222-2222-4222-8222-222222222222';
const LEFT = '33333333-3333-4333-8333-333333333333';

const stat = (id: string, start: string, season = {}, row = {}) => ({
  season_id: id,
  match_wins: 1,
  match_losses: 1,
  champion: false,
  runner_up: false,
  playoff_rank: 5,
  division_name: 'Recreational',
  seasons: { name: id, start_date: start, is_active: false, playoffs_active: false, ...season },
  ...row,
});
const regular = (id: string, row = {}) => ({
  id,
  season_id: 'fall',
  date: '2026-10-16T00:30:00+00:00',
  team1_id: THEM,
  team2_id: US,
  winner_id: US,
  team1_game_wins: 0,
  team2_game_wins: 2,
  ...row,
});
const playoff = (id: string, row = {}) => ({
  id,
  round: 1,
  position: 1,
  match_type: 'finals',
  team1_id: US,
  team2_id: THEM,
  winner_id: THEM,
  team1_score: 1,
  team2_score: 2,
  brackets: { season_id: 'fall', format: 'Double Elimination' },
  ...row,
});

let tables: Record<string, unknown[]>;
beforeEach(() => {
  reads.length = 0;
  tables = {
    stats: [
      stat('spring', '2026-04-23'),
      stat('winter', '2027-01-07', { is_active: true }),
      stat('fall', '2026-10-01'),
    ],
    field: [
      { team_id: THEM, champion: true, division_name: 'Recreational' },
      { team_id: LEFT, champion: false, division_name: 'Hidden' },
      { team_id: US, champion: false, division_name: 'Recreational' },
    ],
    matches: [],
    matches_archive: [regular('m1')],
    playoff_matches: [],
    recap_editions: [],
    recap_edition_versions: [],
  };
  answer = ({ table, calls }) => {
    if (table !== 'team_season_stats') return { data: tables[table] };
    return { data: calls.some(([, args]) => args[0] === 'team_id') ? tables.stats : tables.field };
  };
});

describe('fetchSeasonCardSource', () => {
  it('takes the newest finished season, not the one being played', async () => {
    const source = await fetchSeasonCardSource(US, LAST_SEASON);
    expect(source.season).toMatchObject({ id: 'fall', isOver: true, playoffRank: 5 });
    expect(source.seasons.map(({ id }) => id)).toEqual(['winter', 'fall', 'spring']);
    expect(source.champions).toEqual({ [THEM]: 'Recreational' });
    expect(source.droppedOut).toEqual([LEFT]);
  });

  it('reads nothing about champions or recaps while the playoffs are open', async () => {
    tables.stats = [stat('fall', '2026-10-01', { playoffs_active: true })];
    const source = await fetchSeasonCardSource(US, 'fall');
    expect(source).toMatchObject({ season: { isOver: false }, champions: {}, editions: [] });
    expect(reads.map(({ table }) => table)).not.toContain('recap_editions');
    expect((await fetchSeasonCardSource(US, LAST_SEASON)).season).toBeNull();
  });

  it('puts both match tables and the playoffs on the team’s side, each match once', async () => {
    tables.matches = [
      regular('m1'),
      regular('m2', { winner_id: null, team1_game_wins: 1, team2_game_wins: 1 }),
    ];
    tables.playoff_matches = [
      playoff('p1', { position: 2 }),
      playoff('p2', { brackets: { season_id: 'fall', format: 'Single Elimination' } }),
      playoff('bye', { team2_id: null, winner_id: US }),
    ];
    const { matches } = await fetchSeasonCardSource(US, 'fall');
    expect(
      matches.map(({ id, result, games, opponentId }) => [id, result, games, opponentId])
    ).toEqual([
      ['m1', 'W', [2, 0], THEM],
      ['m2', 'T', [1, 1], THEM],
      ['p1', 'L', [1, 2], THEM],
      ['p2', 'L', [1, 2], THEM],
    ]);
    // In single elimination the second half is the third-place match.
    expect(matches.map(({ playoff: part }) => part?.isFinal)).toEqual([
      undefined,
      undefined,
      true,
      false,
    ]);
    // Two finals of one round are told apart by it.
    expect(matches.map(({ playoff: part }) => part?.position)).toEqual([
      undefined,
      undefined,
      2,
      1,
    ]);
  });

  it('reads every round of the brackets this team played in that season', async () => {
    const legacy = {
      season_id: 'fall',
      format: 'Double Elimination',
      uses_brackets_manager: false,
    };
    tables.playoff_matches = [
      playoff('p1', { bracket_id: 'main', brackets: { ...legacy, uses_brackets_manager: true } }),
      playoff('p2', { bracket_id: 'old', brackets: legacy }),
      playoff('p3', { bracket_id: 'spring', brackets: { ...legacy, season_id: 'spring' } }),
    ];
    const rounds = [
      ['main', 'finals', 2],
      ['main', 'winners', 1],
      ['main', 'finals', 1],
      ['main', 'winners', 1],
      ['old', 'finals', null],
    ].map(([bracket_id, match_type, round]) => ({ bracket_id, match_type, round }));
    const works = answer;
    const isRounds = ({ calls }: Read) => calls.some(([name]) => name === 'in');
    answer = (read) =>
      read.table === 'playoff_matches' && isRounds(read) ? { data: rounds } : works(read);

    const { brackets, matches } = await fetchSeasonCardSource(US, 'fall');
    expect(brackets).toEqual({
      main: { drawable: true, rounds: { finals: [1, 2], winners: [1] } },
      // The bracket page cannot draw a bracket from before brackets-manager.
      old: { drawable: false, rounds: {} },
    });
    expect(matches.find(({ id }) => id === 'p1')?.playoff?.bracketId).toBe('main');
    expect(
      reads.find((read) => read.table === 'playoff_matches' && isRounds(read))?.calls
    ).toContainEqual(['in', ['bracket_id', ['main', 'old']]]);

    answer = (read) =>
      read.table === 'playoff_matches' && isRounds(read)
        ? { data: null, error: { message: 'down' } }
        : works(read);
    await expect(fetchSeasonCardSource(US, 'fall')).rejects.toBeInstanceOf(DatabaseError);
  });

  it('reads only unique seeds from this season’s bracket and tolerates a missing seed read', async () => {
    tables.playoff_matches = [playoff('p1', { bracket_id: 'main' })];
    const seed = (team_id: string, position: number) => ({
      tournament_id: 'main',
      team_id,
      position,
    });
    tables.participant = [
      seed(US, 7),
      seed(THEM, 4),
      seed('other', 4),
      seed('twice', 2),
      seed('twice', 3),
      seed('zero', 0),
      { ...seed('another', 7), tournament_id: 'other' },
    ];
    const { brackets } = await fetchSeasonCardSource(US, 'fall');
    expect(brackets.main.seeds).toEqual({ [US]: 7 });
    const read = reads.find(({ table }) => table === 'participant');
    expect(read?.calls).toContainEqual(['in', ['tournament_id', ['main']]]);
    const works = answer;
    answer = (request) =>
      request.table === 'participant'
        ? { data: null, error: { message: 'unavailable' } }
        : works(request);
    const missing = await fetchSeasonCardSource(US, 'fall');
    expect(missing.brackets.main.seeds).toBeUndefined();
    expect(missing.matches).toHaveLength(2);
  });

  it('asks only for completed matches, and for no player', async () => {
    await fetchSeasonCardSource(US, 'fall');
    for (const table of ['matches', 'matches_archive']) {
      expect(reads.find((read) => read.table === table)?.calls).toContainEqual([
        'eq',
        ['iscompleted', true],
      ]);
    }
    expect(JSON.stringify(reads)).not.toContain('player');
  });

  it('reads a score that was not stored as unknown, not 0–0', async () => {
    tables.matches_archive = [
      regular('m1', { team2_game_wins: 0 }),
      regular('m2', { team1_game_wins: null }),
    ];
    const { matches } = await fetchSeasonCardSource(US, 'fall');
    expect(matches.map(({ games }) => games)).toEqual([null, null]);
  });

  it('takes no score that disagrees with the stored winner', async () => {
    const count = (team1_game_wins: number, team2_game_wins: number, winner_id: string | null) => ({
      team1_game_wins,
      team2_game_wins,
      winner_id,
    });
    tables.matches_archive = [
      regular('won', count(1, 2, US)),
      regular('won 1-2', count(2, 1, US)),
      regular('lost 2-0', count(0, 2, THEM)),
      regular('tied 2-1', count(1, 2, null)),
      regular('tied', count(1, 1, null)),
    ];
    const { matches } = await fetchSeasonCardSource(US, 'fall');
    expect(Object.fromEntries(matches.map(({ id, games }) => [id, games]))).toEqual({
      won: [2, 1],
      'won 1-2': null,
      'lost 2-0': null,
      'tied 2-1': null,
      tied: [1, 1],
    });
  });

  it('quotes published recaps only, each at its published version', async () => {
    tables.recap_editions = [
      { season_slug: 'fall-2026', week_number: 3, published_version_id: 'v2' },
    ];
    tables.recap_edition_versions = [
      {
        id: 'v2',
        blurbs: { [US]: ' A first win. ', [THEM]: 'Not ours.' },
        facts: {
          weekStartIso: 'a',
          weekEndIso: 'b',
          divisions: [{ standings: [{ teamId: US, teamName: 'Old Name' }] }],
        },
      },
    ];
    const { editions } = await fetchSeasonCardSource(US, 'fall');
    expect(editions).toEqual([
      {
        seasonSlug: 'fall-2026',
        weekNumber: 3,
        weekStartIso: 'a',
        weekEndIso: 'b',
        line: 'A first win.',
        names: { [US]: 'Old Name' },
      },
    ]);
    const calls = reads.find(({ table }) => table === 'recap_editions')?.calls;
    expect(calls).toContainEqual(['eq', ['status', 'published']]);
    expect(reads.find(({ table }) => table === 'recap_edition_versions')?.calls).toContainEqual([
      'in',
      ['id', ['v2']],
    ]);
  });

  it('throws when any read fails, and for an address that is no team id', async () => {
    const works = answer;
    answer = (read) =>
      read.table === 'matches_archive' ? { data: null, error: { message: 'down' } } : works(read);
    await expect(fetchSeasonCardSource(US, 'fall')).rejects.toBeInstanceOf(DatabaseError);
    await expect(fetchSeasonCardSource('corn-kitties', 'fall')).rejects.toBeInstanceOf(
      ValidationError
    );
  });
});
