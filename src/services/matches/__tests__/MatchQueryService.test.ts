import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError, NotFoundError } from '@/types/errors';

// ─── Supabase mock ────────────────────────────────────────────────────────────

const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

vi.mock('@/utils/logger', () => ({
  errorLog: vi.fn(),
  warnLog: vi.fn(),
  dbLog: vi.fn(),
  matchLog: vi.fn(),
}));

// Import after mocks
import {
  fetchMatchTeamIds,
  fetchMatchTimeslots,
  fetchOwnPendingReportMatchIds,
  fetchPendingMatches,
  fetchPendingScoresMatches,
  fetchScoreSubmissions,
} from '../MatchQueryService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pgError = (msg = 'query failed') => ({
  message: msg,
  code: '42P01',
  details: null,
  hint: null,
  name: 'PostgrestError',
});

const makeMatch = (overrides: Record<string, unknown> = {}) => ({
  id: 'match-1',
  team1_id: 'team-1',
  team2_id: 'team-2',
  iscompleted: false,
  winner_id: null,
  date: '2026-04-17T18:00:00Z',
  ...overrides,
});

// Chain: .select().eq().is().order() (fetchPendingMatches)
const selectEqIsOrderChain = (result: { data: unknown; error: unknown }) => ({
  select: () => ({ eq: () => ({ is: () => ({ order: () => Promise.resolve(result) }) }) }),
});

// Chain: .select().limit() (fetchPendingScoresMatches)
const selectLimitChain = (result: { data: unknown; error: unknown }) => ({
  select: () => ({ limit: () => Promise.resolve(result) }),
});

// Chain: .select().eq() (fetchMatchTimeslots)
const selectEqChain = (result: { data: unknown; error: unknown }) => ({
  select: () => ({ eq: () => Promise.resolve(result) }),
});

// Chain: .select().eq().order() → for score_submissions
const selectEqOrderDescChain = (result: { data: unknown; error: unknown }) => ({
  select: () => ({ eq: () => ({ order: () => Promise.resolve(result) }) }),
});

// Chain: .select().eq().maybySingle() (fetchMatchTeamIds)
const selectEqMaybeSingleChain = (result: { data: unknown; error: unknown }) => ({
  select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) }),
});

// ─── fetchOwnPendingReportMatchIds ────────────────────────────────────────────

describe('fetchOwnPendingReportMatchIds', () => {
  const chain = (result: { data: unknown; error: unknown }) => {
    const byStatus = vi.fn(() => Promise.resolve(result));
    const byUser = vi.fn(() => ({ eq: byStatus }));
    const select = vi.fn(() => ({ eq: byUser }));
    mockFrom.mockReturnValue({ select });
    return { select, byUser, byStatus };
  };

  it("asks for the user's own pending reports, and only their match", async () => {
    const { select, byUser, byStatus } = chain({
      data: [{ match_id: 'm1' }, { match_id: 'm2' }],
      error: null,
    });

    expect(await fetchOwnPendingReportMatchIds('user-1')).toEqual(['m1', 'm2']);
    expect(mockFrom).toHaveBeenCalledWith('score_submissions');
    expect(select).toHaveBeenCalledWith('match_id');
    expect(byUser).toHaveBeenCalledWith('user_id', 'user-1');
    expect(byStatus).toHaveBeenCalledWith('status', 'pending');
  });

  it('returns no matches when there are no rows', async () => {
    chain({ data: null, error: null });

    expect(await fetchOwnPendingReportMatchIds('user-1')).toEqual([]);
  });

  it('throws DatabaseError on error', async () => {
    chain({ data: null, error: pgError() });

    await expect(fetchOwnPendingReportMatchIds('user-1')).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchPendingMatches ──────────────────────────────────────────────────────

describe('fetchPendingMatches', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns pending matches', async () => {
    mockFrom.mockReturnValue(
      selectEqIsOrderChain({ data: [makeMatch({ iscompleted: true })], error: null })
    );
    const result = await fetchPendingMatches();
    expect(result).toHaveLength(1);
  });

  it('returns empty array when no rows', async () => {
    mockFrom.mockReturnValue(selectEqIsOrderChain({ data: null, error: null }));
    const result = await fetchPendingMatches();
    expect(result).toEqual([]);
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue(selectEqIsOrderChain({ data: null, error: pgError() }));
    await expect(fetchPendingMatches()).rejects.toThrow(DatabaseError);
  });

  it('drops ties an admin already confirmed, and strips metadata', async () => {
    mockFrom.mockReturnValue(
      selectEqIsOrderChain({
        data: [
          { ...makeMatch({ id: 'still-open' }), metadata: null },
          {
            ...makeMatch({ id: 'settled' }),
            metadata: { tie_confirmed_at: '2026-01-01T00:00:00Z' },
          },
        ],
        error: null,
      })
    );
    const result = await fetchPendingMatches();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('still-open');
    expect(result[0]).not.toHaveProperty('metadata');
  });
});

// ─── fetchPendingScoresMatches ────────────────────────────────────────────────

describe('fetchPendingScoresMatches', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns pending score matches from view', async () => {
    mockFrom.mockReturnValue(selectLimitChain({ data: [{ id: 'm-1' }], error: null }));
    const result = await fetchPendingScoresMatches();
    expect(result).toHaveLength(1);
    expect(mockFrom).toHaveBeenCalledWith('v_pending_matches');
  });

  it('returns empty array when no data', async () => {
    mockFrom.mockReturnValue(selectLimitChain({ data: null, error: null }));
    expect(await fetchPendingScoresMatches()).toEqual([]);
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue(selectLimitChain({ data: null, error: pgError() }));
    await expect(fetchPendingScoresMatches()).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchMatchTimeslots ──────────────────────────────────────────────────────

describe('fetchMatchTimeslots', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns timeslots for a date', async () => {
    mockFrom.mockReturnValue(
      selectEqChain({ data: [{ id: 'ts-1', timeslot: '6:30 PM' }], error: null })
    );
    const result = await fetchMatchTimeslots('2026-04-17');
    expect(result).toHaveLength(1);
    expect(mockFrom).toHaveBeenCalledWith('team_timeslots');
  });

  it('returns empty array when no data', async () => {
    mockFrom.mockReturnValue(selectEqChain({ data: null, error: null }));
    expect(await fetchMatchTimeslots('2026-04-17')).toEqual([]);
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue(selectEqChain({ data: null, error: pgError() }));
    await expect(fetchMatchTimeslots('2026-04-17')).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchScoreSubmissions ────────────────────────────────────────────────────

describe('fetchScoreSubmissions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns pending submissions', async () => {
    mockFrom.mockReturnValue(
      selectEqOrderDescChain({ data: [{ id: 'sub-1', status: 'pending' }], error: null })
    );
    const result = await fetchScoreSubmissions();
    expect(result).toHaveLength(1);
    expect(mockFrom).toHaveBeenCalledWith('score_submissions');
  });

  it('returns empty array when no data', async () => {
    mockFrom.mockReturnValue(selectEqOrderDescChain({ data: null, error: null }));
    expect(await fetchScoreSubmissions()).toEqual([]);
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue(selectEqOrderDescChain({ data: null, error: pgError() }));
    await expect(fetchScoreSubmissions()).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchMatchTeamIds ────────────────────────────────────────────────────────

describe('fetchMatchTeamIds', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns team IDs when found', async () => {
    mockFrom.mockReturnValue(
      selectEqMaybeSingleChain({ data: { team1_id: 't1', team2_id: 't2' }, error: null })
    );
    const result = await fetchMatchTeamIds('match-1');
    expect(result.team1_id).toBe('t1');
    expect(result.team2_id).toBe('t2');
  });

  it('throws NotFoundError when match not found', async () => {
    mockFrom.mockReturnValue(selectEqMaybeSingleChain({ data: null, error: null }));
    await expect(fetchMatchTeamIds('match-1')).rejects.toThrow(NotFoundError);
  });

  it('throws DatabaseError on Supabase error', async () => {
    mockFrom.mockReturnValue(selectEqMaybeSingleChain({ data: null, error: pgError() }));
    await expect(fetchMatchTeamIds('match-1')).rejects.toThrow(DatabaseError);
  });
});
