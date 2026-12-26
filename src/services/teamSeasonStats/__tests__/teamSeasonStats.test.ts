import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError, NotFoundError } from '@/types/errors';

interface PostgrestErrorLike {
  message: string;
  code: string;
  details: string | null;
  hint: string | null;
  name: string;
}

interface QueryResult<TData> {
  data: TData | null;
  error: PostgrestErrorLike | null;
}

interface SeasonRow {
  season_id: string;
  match_wins: number;
  match_losses: number;
  game_wins: number;
  game_losses: number;
  sos: number;
  power_score: number;
  champion: boolean;
  runner_up: boolean;
  playoff_rank: number | null;
  division_name: string;
  seasons: {
    id: string;
    name: string;
    start_date: string;
    is_archived?: boolean;
  };
}

const mockFrom = vi.fn();
const mockErrorLog = vi.fn();
const mockDbLog = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => mockFrom(table),
  },
}));

vi.mock('@/utils/logger', () => ({
  errorLog: (...args: unknown[]) => mockErrorLog(...args),
  dbLog: (...args: unknown[]) => mockDbLog(...args),
}));

vi.mock('@/services/divisions/RealDivisionService', () => ({
  fetchRealDivisionOverrides: vi.fn(),
}));

vi.mock('@/services/teamSeasonStats/calculations', () => ({
  processSeasonMatches: vi.fn(() => ({
    sweeps: 0,
    closeWins: 0,
    closeLosses: 0,
    divisionRecords: {},
    playoffWins: 0,
    playoffLosses: 0,
  })),
  calculatePowerScoreTrend: vi.fn(() => 'up'),
  getPowerScoreTrendCounts: vi.fn(() => null),
  calculateBestWorstDivisionTiers: vi.fn(() => ({
    bestDivisionTier: 'Gold',
    worstDivisionTier: 'Silver',
  })),
}));

import { fetchRealDivisionOverrides } from '@/services/divisions/RealDivisionService';
import { processSeasonMatches } from '@/services/teamSeasonStats/calculations';

import { fetchSeasonBreakdown } from '../fetchSeasonBreakdown';
import { batchUpdateSeasonStats } from '../updates';

const createSeasonStatsQuery = <TData>(result: QueryResult<TData>, selects: string[]) => ({
  select: (columns: string) => {
    selects.push(columns);
    return {
      eq: () => ({
        order: () => Promise.resolve(result),
      }),
    };
  },
});

const createPagedSelectQuery = <TData>(result: QueryResult<TData>, selects: string[]) => ({
  select: (columns: string) => {
    selects.push(columns);
    return { order: () => ({ order: () => ({ range: () => Promise.resolve(result) }) }) };
  },
});

const createOrEqQuery = <TData>(result: QueryResult<TData>, selects: string[]) => ({
  select: (columns: string) => {
    selects.push(columns);
    return {
      or: () => ({
        eq: () => Promise.resolve(result),
      }),
    };
  },
});

const createOrNotQuery = <TData>(result: QueryResult<TData>, selects: string[]) => ({
  select: (columns: string) => {
    selects.push(columns);
    return {
      or: () => ({
        not: () => Promise.resolve(result),
      }),
    };
  },
});

const createInQuery = <TData>(result: QueryResult<TData>, selects: string[]) => ({
  select: (columns: string) => {
    selects.push(columns);
    return {
      in: () => Promise.resolve(result),
    };
  },
});

const seasonRow = (overrides?: Partial<SeasonRow>): SeasonRow => ({
  season_id: 's1',
  match_wins: 8,
  match_losses: 2,
  game_wins: 17,
  game_losses: 7,
  sos: 0.71,
  power_score: 0.9,
  champion: true,
  runner_up: false,
  playoff_rank: 1,
  division_name: 'Alpha',
  seasons: { id: 's1', name: 'Season 1', start_date: '2025-01-01' },
  ...overrides,
});

// Valid v4 UUID — fetchSeasonBreakdownQueries guards teamId before querying.
const TEAM_ID = '11111111-1111-4111-8111-111111111111';

describe('fetchSeasonBreakdown', () => {
  const selectCalls: Record<string, string[]> = {
    team_season_stats: [],
    matches: [],
    matches_archive: [],
    playoff_matches: [],
    brackets: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Object.values(selectCalls).forEach((arr) => arr.splice(0, arr.length));
  });

  const setupQueries = (overrides?: Partial<Record<string, QueryResult<unknown>>>) => {
    // No real divisions by default, so these tests see the stored names as before.
    vi.mocked(fetchRealDivisionOverrides).mockResolvedValue(new Map());
    const results: Record<string, QueryResult<unknown>> = {
      team_season_stats: {
        data: [seasonRow(), seasonRow({ season_id: 's2', power_score: 0.6 })],
        error: null,
      },
      all_team_season_stats: {
        data: [
          { team_id: TEAM_ID, season_id: 's1', division_name: 'Alpha' },
          { team_id: 'team-2', season_id: 's1', division_name: 'Beta' },
        ],
        error: null,
      },
      matches: {
        data: [
          {
            winner_id: TEAM_ID,
            loser_id: 'team-2',
            team1_game_wins: 2,
            team2_game_wins: 1,
            team1_id: TEAM_ID,
            team2_id: 'team-2',
            season_id: 's1',
          },
          {
            winner_id: TEAM_ID,
            loser_id: 'team-3',
            team1_game_wins: 2,
            team2_game_wins: 0,
            team1_id: TEAM_ID,
            team2_id: 'team-3',
            season_id: 's2',
          },
        ],
        error: null,
      },
      matches_archive: { data: [], error: null },
      playoff_matches: {
        data: [
          {
            winner_id: TEAM_ID,
            loser_id: 'team-4',
            team1_score: 2,
            team2_score: 1,
            team1_id: TEAM_ID,
            team2_id: 'team-4',
            bracket_id: 'b1',
          },
        ],
        error: null,
      },
      brackets: {
        data: [{ id: 'b1', season_id: 's1', divisions: { division_weight: 1 } }],
        error: null,
      },
    };

    const merged = { ...results, ...overrides } as Record<string, QueryResult<unknown>>;

    mockFrom.mockImplementation((table: string) => {
      if (table === 'team_season_stats') {
        if (selectCalls.team_season_stats.length === 0) {
          return createSeasonStatsQuery(merged.team_season_stats, selectCalls.team_season_stats);
        }
        return createPagedSelectQuery(merged.all_team_season_stats, selectCalls.team_season_stats);
      }
      if (table === 'matches') return createOrEqQuery(merged.matches, selectCalls.matches);
      if (table === 'matches_archive') {
        return createOrEqQuery(merged.matches_archive, selectCalls.matches_archive);
      }
      if (table === 'playoff_matches') {
        return createOrNotQuery(merged.playoff_matches, selectCalls.playoff_matches);
      }
      if (table === 'brackets') return createInQuery(merged.brackets, selectCalls.brackets);
      throw new Error(`Unexpected table: ${table}`);
    });
  };

  it('marks a shared place and links the one bracket of that season', async () => {
    const row = (team_id: string, season_id: string, division_name: string, rank: number) => ({
      team_id,
      season_id,
      division_name,
      playoff_rank: rank,
    });
    setupQueries({
      team_season_stats: {
        data: [seasonRow({ playoff_rank: 5 }), seasonRow({ season_id: 's2', playoff_rank: 5 })],
        error: null,
      },
      all_team_season_stats: {
        data: [
          row(TEAM_ID, 's1', 'Alpha', 5),
          row('team-2', 's1', 'Alpha', 5),
          row(TEAM_ID, 's2', 'Alpha', 5),
          // Same place, but another division: not a tie.
          row('team-3', 's2', 'Beta', 5),
        ],
        error: null,
      },
    });

    const result = await fetchSeasonBreakdown(TEAM_ID);

    expect(result?.seasons.map((s) => s.isTiedPlace)).toEqual([true, false]);
    expect(result?.seasons.map((s) => s.bracketHref)).toEqual([
      '/playoffs?season=s1&bracket=b1',
      null,
    ]);
  });

  it('puts an empty place under review only in a closed season the team played in', async () => {
    const played = {
      sweeps: 0,
      closeWins: 0,
      closeLosses: 0,
      divisionRecords: {} as never,
      playoffWins: 3,
      playoffLosses: 2,
    };
    const absent = { ...played, playoffWins: 0, playoffLosses: 0 };
    vi.mocked(processSeasonMatches)
      .mockReturnValueOnce(played)
      .mockReturnValueOnce(played)
      .mockReturnValueOnce(absent);
    const open = (id: string, is_archived: boolean) =>
      seasonRow({
        season_id: id,
        playoff_rank: null,
        seasons: { id, name: id, start_date: '2025-01-01', is_archived },
      });
    setupQueries({
      team_season_stats: {
        data: [open('s1', true), open('s2', false), open('s3', true)],
        error: null,
      },
    });

    const result = await fetchSeasonBreakdown(TEAM_ID);

    expect(result?.seasons.map((s) => s.isPlaceUnderReview)).toEqual([true, false, false]);
  });

  it('filters and groups records by season, then computes aggregated values', async () => {
    setupQueries();

    const result = await fetchSeasonBreakdown(TEAM_ID);

    expect(result?.seasons).toHaveLength(2);
    expect(result?.seasons.map((s) => s.seasonId)).toEqual(['s1', 's2']);
    expect(result?.averagePowerScore).toBe(75);
    expect(result?.bestSeason?.seasonId).toBe('s1');
    expect(result?.worstSeason?.seasonId).toBe('s2');
  });

  it('returns null when no season rows exist', async () => {
    setupQueries({ team_season_stats: { data: [], error: null } });

    const result = await fetchSeasonBreakdown(TEAM_ID);

    expect(result).toBeNull();
  });

  it('throws DatabaseError when team season stats query fails', async () => {
    setupQueries({
      team_season_stats: {
        data: null,
        error: {
          message: 'query failed',
          code: '42P01',
          details: null,
          hint: null,
          name: 'PostgrestError',
        },
      },
    });

    await expect(fetchSeasonBreakdown(TEAM_ID)).rejects.toThrow(DatabaseError);
  });

  it.each([
    ['all team season stats', 'all_team_season_stats'],
    ['current matches', 'matches'],
    ['archived matches', 'matches_archive'],
    ['playoff matches', 'playoff_matches'],
    ['bracket info', 'brackets'],
  ] as const)('throws DatabaseError when %s enrichment query fails', async (_label, resultKey) => {
    const enrichmentError = {
      message: 'temporary failure',
      code: '57014',
      details: null,
      hint: null,
      name: 'PostgrestError',
    };

    setupQueries({
      [resultKey]: { data: null, error: enrichmentError },
    });

    await expect(fetchSeasonBreakdown(TEAM_ID)).rejects.toThrow(DatabaseError);
  });

  it('does not query brackets when playoff matches have no bracket ids', async () => {
    setupQueries({ playoff_matches: { data: [], error: null } });

    const result = await fetchSeasonBreakdown(TEAM_ID);

    expect(result?.seasons).toHaveLength(2);
    expect(selectCalls.brackets).toHaveLength(0);
  });

  it('uses explicit column lists in all select queries', async () => {
    setupQueries();

    await fetchSeasonBreakdown(TEAM_ID);

    const allSelects = [
      ...selectCalls.team_season_stats,
      ...selectCalls.matches,
      ...selectCalls.matches_archive,
      ...selectCalls.playoff_matches,
      ...selectCalls.brackets,
    ];

    expect(allSelects.length).toBeGreaterThan(0);
    allSelects.forEach((columns) => {
      expect(columns).not.toContain('*');
    });

    expect(selectCalls.team_season_stats[0]).toContain('season_id');
    expect(selectCalls.matches[0]).toContain('winner_id');
    expect(selectCalls.playoff_matches[0]).toContain('bracket_id');
    expect(selectCalls.brackets[0]).toContain('divisions(division_weight)');
  });

  describe('real division of a dropped-out (Hidden) team', () => {
    // The division map the (mocked) season maths receives for season s1.
    const divisionMapPassedFor = (seasonId: string) =>
      vi.mocked(processSeasonMatches).mock.calls.find(([, id]) => id === seasonId)?.[4];

    const hiddenOpponent = {
      all_team_season_stats: {
        data: [
          { team_id: TEAM_ID, season_id: 's1', division_name: 'Alpha' },
          { team_id: 'team-2', season_id: 's1', division_name: 'Hidden' },
          { team_id: 'team-3', season_id: 's2', division_name: 'Beta' },
        ],
        error: null,
      },
    };

    it('hands the real division to the season maths in place of Hidden', async () => {
      setupQueries(hiddenOpponent);
      vi.mocked(fetchRealDivisionOverrides).mockResolvedValue(
        new Map([['team-2_s1', 'Recreational']])
      );

      await fetchSeasonBreakdown(TEAM_ID);

      expect(divisionMapPassedFor('s1')?.get('team-2_s1')).toBe('Recreational');
      expect(vi.mocked(fetchRealDivisionOverrides)).toHaveBeenCalledTimes(1);
    });

    it('keeps a real stored division when an override disagrees', async () => {
      setupQueries(hiddenOpponent);
      vi.mocked(fetchRealDivisionOverrides).mockResolvedValue(
        new Map([['team-3_s2', 'Recreational']])
      );

      await fetchSeasonBreakdown(TEAM_ID);

      expect(divisionMapPassedFor('s2')?.get('team-3_s2')).toBe('Beta');
    });

    it('leaves the stored names alone when there are no overrides', async () => {
      setupQueries(hiddenOpponent);

      await fetchSeasonBreakdown(TEAM_ID);

      expect(divisionMapPassedFor('s1')?.get('team-2_s1')).toBe('Hidden');
    });
  });

  // These pin the default division weight (0.85) in fetchSeasonBreakdown.ts as it is today.
  // They read the bracket info that the (mocked) season maths receives for a playoff game.
  // They claim no league rule.
  describe("default division weight for a playoff bracket (today's behaviour)", () => {
    const bracketInfoPassedFor = (seasonId: string) => {
      const call = vi.mocked(processSeasonMatches).mock.calls.find(([, id]) => id === seasonId);
      return call?.[3].map((match) => match.bracketInfo);
    };

    // The type says the weight is optional, but the database can also send null.
    it.each([
      { label: 'null', divisions: { division_weight: null }, expected: 0.85 },
      { label: 'missing', divisions: {}, expected: 0.85 },
      { label: '0', divisions: { division_weight: 0 }, expected: 0 },
      { label: '1', divisions: { division_weight: 1 }, expected: 1 },
    ])(
      "division weight $label reaches the season maths as $expected (today's behaviour)",
      async ({ divisions, expected }) => {
        setupQueries({
          brackets: { data: [{ id: 'b1', season_id: 's1', divisions }], error: null },
        });

        await fetchSeasonBreakdown(TEAM_ID);

        expect(bracketInfoPassedFor('s1')).toEqual([
          { season_id: 's1', division_weight: expected },
        ]);
      }
    );

    // Here the inner default is skipped; the default in mappers.ts gives the 0.85.
    it("a bracket with no division reaches the season maths as 0.85 (today's behaviour)", async () => {
      setupQueries({
        brackets: { data: [{ id: 'b1', season_id: 's1', divisions: null }], error: null },
      });

      await fetchSeasonBreakdown(TEAM_ID);

      expect(bracketInfoPassedFor('s1')).toEqual([{ season_id: 's1', division_weight: 0.85 }]);
    });
  });
});

describe('batchUpdateSeasonStats', () => {
  /** Every write in order, as "table team". */
  let writes: string[];
  /** The division name each team has in the archive. */
  let archived: Map<string, string>;
  const update = (team_id: string) => ({
    team_id,
    season_id: 's1',
    division_name: 'Alpha',
    playoff_rank: 1,
  });

  /** `fails` answers for one write: an error, no row, or null for a good write. */
  const setupWrites = (
    fails: (table: string, teamId: string) => PostgrestErrorLike | 'no row' | null = () => null
  ) => {
    mockFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: () => Promise.resolve({ data: { divisionname: 'Old' }, error: null }),
          }),
        }),
      }),
      update: (values: { divisionname?: string }) => ({
        eq: (_team: string, teamId: string) => ({
          eq: () => ({
            select: () => {
              writes.push(`${table} ${teamId}`);
              if (values.divisionname) archived.set(teamId, values.divisionname);
              const failure = fails(table, teamId);
              return Promise.resolve(
                failure === 'no row' || !failure
                  ? { data: failure ? [] : [{ team_id: teamId }], error: null }
                  : { data: null, error: failure }
              );
            },
          }),
        }),
      }),
    }));
  };

  const boom: PostgrestErrorLike = {
    message: 'boom',
    code: '500',
    details: null,
    hint: null,
    name: 'PostgrestError',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    writes = [];
    archived = new Map();
  });

  it('returns early when updates list is empty', async () => {
    await batchUpdateSeasonStats([]);

    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockDbLog).not.toHaveBeenCalled();
  });

  it('updates both tables and logs start/end messages', async () => {
    setupWrites();
    await batchUpdateSeasonStats([update('t1'), update('t2')]);

    expect([...writes].sort()).toEqual([
      'team_details_archive t1',
      'team_details_archive t2',
      'team_season_stats t1',
      'team_season_stats t2',
    ]);
    expect(mockDbLog).toHaveBeenNthCalledWith(1, 'Updating 2 team season stats...');
    expect(mockDbLog).toHaveBeenNthCalledWith(2, 'Successfully updated 2 team season stats');
  });

  // The editor reads team_season_stats. Written last, a team saved halfway is
  // still an unsaved change there, and a second save repairs both tables.
  it('does not write the season stats of a team whose archive write failed', async () => {
    setupWrites((table, id) => (table === 'team_details_archive' && id === 't1' ? boom : null));

    await expect(batchUpdateSeasonStats([update('t1'), update('t2')])).rejects.toMatchObject({
      name: 'PartialSaveError',
      failedIds: ['t1'],
    });
    expect(writes).not.toContain('team_season_stats t1');
    expect(writes).toContain('team_season_stats t2');
  });

  // An admin can give the edit up. The archive must not hold it then.
  it('puts the archived division back when the season stats write fails', async () => {
    setupWrites((table, id) => (table === 'team_season_stats' && id === 't1' ? boom : null));

    await expect(batchUpdateSeasonStats([update('t1'), update('t2')])).rejects.toMatchObject({
      failedIds: ['t1'],
    });
    expect(archived.get('t1')).toBe('Old');
    expect(archived.get('t2')).toBe('Alpha');
  });

  it('tries every team, also those in a later batch, and names all that failed', async () => {
    const ids = Array.from({ length: 12 }, (_, i) => `t${i}`);
    setupWrites((table, id) =>
      table === 'team_season_stats' && ['t3', 't11'].includes(id) ? boom : null
    );

    await expect(batchUpdateSeasonStats(ids.map(update))).rejects.toMatchObject({
      failedIds: ['t3', 't11'],
    });
    // Two writes for each of 12 teams, and the archive put back for the two that failed.
    expect(writes).toHaveLength(26);
  });

  it('counts a write that changed no row as a failure', async () => {
    setupWrites((table) => (table === 'team_season_stats' ? 'no row' : null));

    await expect(batchUpdateSeasonStats([update('t1')])).rejects.toMatchObject({
      failedIds: ['t1'],
      reason: expect.any(NotFoundError),
    });
  });
});
