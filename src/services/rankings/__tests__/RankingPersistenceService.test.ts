import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

// ─── Supabase mock ────────────────────────────────────────────────────────────

const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => mockFrom(table),
  },
}));

vi.mock('@/utils/logger', () => ({
  errorLog: vi.fn(),
  matchLog: vi.fn(),
  teamLog: vi.fn(),
  authLog: vi.fn(),
  warnLog: vi.fn(),
  scoreLog: vi.fn(),
  dbLog: vi.fn(),
}));

// Import after mocks
import { loadRankingsFromDatabase } from '../RankingPersistenceService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pgError = (message = 'query failed', code = '42P01') => ({
  message,
  code,
  details: null,
  hint: null,
  name: 'PostgrestError',
});

/**
 * Returns a chain mock for 'ranking_snapshots' load:
 *   .from('ranking_snapshots').select('team_id, rank_position').eq('season_id', id)
 */
const loadSnapshotsChain = (result: { data: unknown; error: unknown | null }) => ({
  select: () => ({
    eq: () => Promise.resolve(result),
  }),
});

/**
 * Returns a chain mock for querying the 'seasons' table:
 *   .from('seasons').select('id').eq('is_active', true).maybeSingle()
 */
const seasonsSelectChain = (
  result: { data: unknown; error: unknown | null },
  eqCalls: unknown[][] = []
) => {
  // eq() can be chained: the playoffs fallback filters on two columns.
  const chain = {
    eq: (...args: unknown[]) => {
      eqCalls.push(args);
      return chain;
    },
    maybeSingle: () => Promise.resolve(result),
  };
  return { select: () => chain };
};

// ─── loadRankingsFromDatabase ────────────────────────────────────────────────

describe('loadRankingsFromDatabase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a rank map when given a seasonId', async () => {
    mockFrom.mockReturnValue(
      loadSnapshotsChain({
        data: [
          { team_id: 't1', rank_position: 1 },
          { team_id: 't2', rank_position: 2 },
        ],
        error: null,
      })
    );

    const result = await loadRankingsFromDatabase('season-1');

    expect(result).toEqual({ t1: 1, t2: 2 });
  });

  it('returns empty object when no rows exist', async () => {
    mockFrom.mockReturnValue(loadSnapshotsChain({ data: [], error: null }));

    const result = await loadRankingsFromDatabase('season-1');

    expect(result).toEqual({});
  });

  it('throws DatabaseError when the snapshots query fails', async () => {
    mockFrom.mockReturnValue(loadSnapshotsChain({ data: null, error: pgError('select failed') }));

    await expect(loadRankingsFromDatabase('season-1')).rejects.toThrow(DatabaseError);
  });

  it('resolves the active season id via getCurrentSeasonId when seasonId is omitted', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'seasons') {
        return seasonsSelectChain({ data: { id: 'active-season' }, error: null });
      }
      if (table === 'ranking_snapshots') {
        return loadSnapshotsChain({
          data: [
            { team_id: 't1', rank_position: 1 },
            { team_id: 't2', rank_position: 2 },
          ],
          error: null,
        });
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const result = await loadRankingsFromDatabase();

    expect(result).toEqual({ t1: 1, t2: 2 });
    expect(mockFrom).toHaveBeenCalledWith('seasons');
    expect(mockFrom).toHaveBeenCalledWith('ranking_snapshots');
  });

  it('falls back to the playoffs-active season when no season is active', async () => {
    const seasonResults = [
      { data: null, error: null },
      { data: { id: 'playoff-season' }, error: null },
    ];
    let seasonCall = 0;
    const snapshotEq = vi.fn();
    mockFrom.mockImplementation((table: string) => {
      if (table === 'seasons') {
        return seasonsSelectChain(seasonResults[seasonCall++]);
      }
      return {
        select: () => ({
          eq: (...args: unknown[]) => {
            snapshotEq(...args);
            return Promise.resolve({ data: [{ team_id: 't1', rank_position: 1 }], error: null });
          },
        }),
      };
    });

    const result = await loadRankingsFromDatabase();

    expect(result).toEqual({ t1: 1 });
    expect(snapshotEq).toHaveBeenCalledWith('season_id', 'playoff-season');
  });

  it('ignores an archived season that still has playoffs_active set', async () => {
    const playoffEqCalls: unknown[][] = [];
    const seasonResults = [
      { data: null, error: null },
      { data: { id: 'playoff-season' }, error: null },
    ];
    let seasonCall = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === 'seasons') {
        const call = seasonCall++;
        return seasonsSelectChain(seasonResults[call], call === 1 ? playoffEqCalls : []);
      }
      return loadSnapshotsChain({ data: [], error: null });
    });

    await loadRankingsFromDatabase();

    expect(playoffEqCalls).toEqual([
      ['playoffs_active', true],
      ['is_archived', false],
    ]);
  });

  it('throws DatabaseError when the playoffs-active season lookup fails', async () => {
    const seasonResults = [
      { data: null, error: null },
      { data: null, error: pgError('playoffs lookup failed') },
    ];
    let seasonCall = 0;
    mockFrom.mockImplementation(() => seasonsSelectChain(seasonResults[seasonCall++]));

    await expect(loadRankingsFromDatabase()).rejects.toThrow(DatabaseError);
  });

  // Between seasons no season is active or in playoffs. That is no data, not
  // an error: the NotFound it used to throw was logged on every Team and
  // Standings load all off-season.
  it('returns no rankings and reads no snapshots when no season is current', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'seasons') {
        return seasonsSelectChain({ data: null, error: null });
      }
      return loadSnapshotsChain({ data: [{ team_id: 't1', rank_position: 1 }], error: null });
    });

    await expect(loadRankingsFromDatabase()).resolves.toEqual({});
    expect(mockFrom.mock.calls.map((call) => call[0])).toEqual(['seasons', 'seasons']);
  });

  it('throws DatabaseError when seasonId is omitted and the seasons query fails', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'seasons') {
        return seasonsSelectChain({ data: null, error: pgError('seasons fetch failed') });
      }
      return loadSnapshotsChain({ data: [], error: null });
    });

    await expect(loadRankingsFromDatabase()).rejects.toThrow(DatabaseError);
  });
});
