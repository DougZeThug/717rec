import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BusinessLogicError, DatabaseError } from '@/types/errors';

// ─── Supabase mock ────────────────────────────────────────────────────────────

const { mockFrom, mockRpc, mockAuth } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
  mockAuth: { getUser: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => mockFrom(table),
    rpc: (fn: string, args: unknown) => mockRpc(fn, args),
    auth: mockAuth,
  },
}));

vi.mock('@/utils/logger', () => ({
  errorLog: vi.fn(),
  warnLog: vi.fn(),
  dbLog: vi.fn(),
}));

// Import after mocks
import { SeasonLifecycleService } from '../SeasonLifecycleService';
import { SeasonParticipationService } from '../SeasonParticipationService';
import { SeasonQueryService } from '../SeasonQueryService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pgError = (msg = 'query failed', code = '42P01') => ({
  message: msg,
  code,
  details: null,
  hint: null,
  name: 'PostgrestError',
});

const makeSeason = (overrides: Record<string, unknown> = {}) => ({
  id: 's-1',
  name: 'Season 1',
  is_active: true,
  is_archived: false,
  start_date: '2026-01-01',
  end_date: null,
  created_at: '2026-01-01T00:00:00Z',
  champion_team_id: null,
  runner_up_team_id: null,
  confirmation_open: false,
  ...overrides,
});

// ─── fetchSeasons ─────────────────────────────────────────────────────────────

describe('SeasonQueryService.fetchSeasons', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns seasons list on success', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ order: () => Promise.resolve({ data: [makeSeason()], error: null }) }),
    });
    const result = await SeasonQueryService.fetchSeasons();
    expect(result).toHaveLength(1);
    expect(mockFrom).toHaveBeenCalledWith('seasons');
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ order: () => Promise.resolve({ data: null, error: pgError() }) }),
    });
    await expect(SeasonQueryService.fetchSeasons()).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchActiveSeason ────────────────────────────────────────────────────────

describe('SeasonQueryService.fetchActiveSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the active season when exactly one exists', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => Promise.resolve({ data: [makeSeason()], error: null }) }),
    });
    const result = await SeasonQueryService.fetchActiveSeason();
    expect(result).toMatchObject({ id: 's-1' });
  });

  it('returns null when no active seasons', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
    });
    expect(await SeasonQueryService.fetchActiveSeason()).toBeNull();
  });

  it('throws BusinessLogicError when multiple active seasons found', async () => {
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () =>
          Promise.resolve({
            data: [makeSeason({ id: 's-1' }), makeSeason({ id: 's-2' })],
            error: null,
          }),
      }),
    });
    await expect(SeasonQueryService.fetchActiveSeason()).rejects.toThrow(BusinessLogicError);
  });

  it('throws DatabaseError on DB error', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => Promise.resolve({ data: null, error: pgError() }) }),
    });
    await expect(SeasonQueryService.fetchActiveSeason()).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchConfirmationSeason ──────────────────────────────────────────────────

describe('SeasonQueryService.fetchConfirmationSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  const chain = (result: { data: unknown; error: unknown }) => ({
    select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) }) }),
  });

  it('returns season when confirmation is open', async () => {
    mockFrom.mockReturnValue(chain({ data: makeSeason({ confirmation_open: true }), error: null }));
    const result = await SeasonQueryService.fetchConfirmationSeason();
    expect(result).toMatchObject({ confirmation_open: true });
  });

  // maybeSingle(): with confirmation closed there is no row and no error (single() was a 406).
  it('returns null when confirmation is closed (no row)', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: null }));
    expect(await SeasonQueryService.fetchConfirmationSeason()).toBeNull();
  });

  it('returns null when PGRST116 (more than one row), as before', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: pgError('two rows', 'PGRST116') }));
    expect(await SeasonQueryService.fetchConfirmationSeason()).toBeNull();
  });

  it('throws DatabaseError on other errors', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: pgError() }));
    await expect(SeasonQueryService.fetchConfirmationSeason()).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchTeamParticipation ───────────────────────────────────────────────────

describe('SeasonParticipationService.fetchTeamParticipation', () => {
  beforeEach(() => vi.clearAllMocks());

  const chain = (result: { data: unknown; error: unknown }) => ({
    select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) }) }),
  });

  it('returns participation record when found', async () => {
    const row = {
      id: 'p-1',
      season_id: 's-1',
      team_id: 't-1',
      status: 'PLAYING' as const,
      submitted_by: null,
      submitted_by_name: null,
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    };
    mockFrom.mockReturnValue(chain({ data: row, error: null }));
    const result = await SeasonParticipationService.fetchTeamParticipation('s-1', 't-1');
    expect(result).toMatchObject({ status: 'PLAYING' });
  });

  it('returns null when not found', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: null }));
    expect(await SeasonParticipationService.fetchTeamParticipation('s-1', 't-1')).toBeNull();
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: pgError() }));
    await expect(SeasonParticipationService.fetchTeamParticipation('s-1', 't-1')).rejects.toThrow(
      DatabaseError
    );
  });
});

// ─── fetchSeasonParticipations ────────────────────────────────────────────────

describe('SeasonParticipationService.fetchSeasonParticipations', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns participations array on success', async () => {
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => Promise.resolve({ data: [{ id: 'p-1', status: 'PLAYING' }], error: null }),
      }),
    });
    const result = await SeasonParticipationService.fetchSeasonParticipations('s-1');
    expect(result).toHaveLength(1);
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => Promise.resolve({ data: null, error: pgError() }) }),
    });
    await expect(SeasonParticipationService.fetchSeasonParticipations('s-1')).rejects.toThrow(
      DatabaseError
    );
  });
});

// ─── submitParticipation ──────────────────────────────────────────────────────

describe('SeasonParticipationService.submitParticipation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns upserted record on success', async () => {
    mockAuth.getUser.mockResolvedValue({ data: { user: { id: 'u-1' } } });
    mockFrom.mockReturnValue({
      upsert: () => ({
        select: () => ({
          single: () => Promise.resolve({ data: { id: 'p-1', status: 'PLAYING' }, error: null }),
        }),
      }),
    });
    const result = await SeasonParticipationService.submitParticipation({
      seasonId: 's-1',
      teamId: 't-1',
      status: 'PLAYING',
    });
    expect(result).toMatchObject({ status: 'PLAYING' });
  });

  it('throws DatabaseError on upsert error', async () => {
    mockAuth.getUser.mockResolvedValue({ data: { user: { id: 'u-1' } } });
    mockFrom.mockReturnValue({
      upsert: () => ({
        select: () => ({ single: () => Promise.resolve({ data: null, error: pgError() }) }),
      }),
    });
    await expect(
      SeasonParticipationService.submitParticipation({
        seasonId: 's-1',
        teamId: 't-1',
        status: 'PLAYING',
      })
    ).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchHistoricalSeasons ───────────────────────────────────────────────────

describe('SeasonQueryService.fetchHistoricalSeasons', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns seasons on success', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ order: () => Promise.resolve({ data: [makeSeason()], error: null }) }),
    });
    const result = await SeasonQueryService.fetchHistoricalSeasons();
    expect(result).toHaveLength(1);
  });

  it('returns empty array when null', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ order: () => Promise.resolve({ data: null, error: null }) }),
    });
    expect(await SeasonQueryService.fetchHistoricalSeasons()).toEqual([]);
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ order: () => Promise.resolve({ data: null, error: pgError() }) }),
    });
    await expect(SeasonQueryService.fetchHistoricalSeasons()).rejects.toThrow(DatabaseError);
  });
});

// ─── createSeason ─────────────────────────────────────────────────────────────

describe('SeasonLifecycleService.createSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns new season on success', async () => {
    mockFrom.mockReturnValue({
      insert: () => ({
        select: () => ({ single: () => Promise.resolve({ data: makeSeason(), error: null }) }),
      }),
    });
    const result = await SeasonLifecycleService.createSeason({
      name: 'Season 1',
      start_date: '2026-01-01',
    });
    expect(result).toMatchObject({ id: 's-1' });
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue({
      insert: () => ({
        select: () => ({ single: () => Promise.resolve({ data: null, error: pgError() }) }),
      }),
    });
    await expect(
      SeasonLifecycleService.createSeason({ name: 'Season 1', start_date: '2026-01-01' })
    ).rejects.toThrow(DatabaseError);
  });

  // The column default is set by a migration that is applied by hand, so the
  // insert must carry is_active itself. Leaving it to the default risks a second
  // active season, which makes fetchActiveSeason throw.
  it('creates the season inactive rather than relying on the column default', async () => {
    const insertSpy = vi.fn(() => ({
      select: () => ({ single: () => Promise.resolve({ data: makeSeason(), error: null }) }),
    }));
    mockFrom.mockReturnValue({ insert: insertSpy });

    await SeasonLifecycleService.createSeason({
      name: 'Season 1',
      start_date: '2026-01-01',
      end_date: '2026-06-01',
    });

    expect(insertSpy).toHaveBeenCalledWith([
      {
        name: 'Season 1',
        start_date: '2026-01-01',
        end_date: '2026-06-01',
        is_active: false,
      },
    ]);
  });
});

// ─── updateSeason ─────────────────────────────────────────────────────────────

describe('SeasonLifecycleService.updateSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns updated season on success', async () => {
    mockFrom.mockReturnValue({
      update: () => ({
        eq: () => ({
          select: () => ({
            single: () => Promise.resolve({ data: makeSeason({ name: 'Updated' }), error: null }),
          }),
        }),
      }),
    });
    const result = await SeasonLifecycleService.updateSeason('s-1', {
      name: 'Updated',
      start_date: '2026-01-01',
    });
    expect(result).toMatchObject({ name: 'Updated' });
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue({
      update: () => ({
        eq: () => ({
          select: () => ({ single: () => Promise.resolve({ data: null, error: pgError() }) }),
        }),
      }),
    });
    await expect(
      SeasonLifecycleService.updateSeason('s-1', { name: 'X', start_date: '2026-01-01' })
    ).rejects.toThrow(DatabaseError);
  });
});

// ─── setSeasonConfirmationOpen ────────────────────────────────────────────────

describe('SeasonLifecycleService.setSeasonConfirmationOpen', () => {
  beforeEach(() => vi.clearAllMocks());

  const chain = (result: { data: unknown; error: unknown }) => {
    const update = vi.fn(() => ({
      eq: () => ({ select: () => ({ single: () => Promise.resolve(result) }) }),
    }));
    return { chainMock: { update }, update };
  };

  it('writes the flag and returns the season', async () => {
    const { chainMock, update } = chain({
      data: makeSeason({ confirmation_open: true }),
      error: null,
    });
    mockFrom.mockReturnValue(chainMock);

    const result = await SeasonLifecycleService.setSeasonConfirmationOpen('s-1', true);

    expect(update).toHaveBeenCalledWith({ confirmation_open: true });
    expect(result).toMatchObject({ confirmation_open: true });
  });

  it('can close confirmation again', async () => {
    const { chainMock, update } = chain({
      data: makeSeason({ confirmation_open: false }),
      error: null,
    });
    mockFrom.mockReturnValue(chainMock);

    await SeasonLifecycleService.setSeasonConfirmationOpen('s-1', false);

    expect(update).toHaveBeenCalledWith({ confirmation_open: false });
  });

  it('throws DatabaseError on error', async () => {
    const { chainMock } = chain({ data: null, error: pgError() });
    mockFrom.mockReturnValue(chainMock);

    await expect(SeasonLifecycleService.setSeasonConfirmationOpen('s-1', true)).rejects.toThrow(
      DatabaseError
    );
  });
});

// ─── activateSeason ───────────────────────────────────────────────────────────

describe('SeasonLifecycleService.activateSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns season data on success', async () => {
    mockRpc.mockResolvedValue({ data: makeSeason(), error: null });
    const result = await SeasonLifecycleService.activateSeason('s-1');
    expect(mockRpc).toHaveBeenCalledWith('activate_season', { season_id: 's-1' });
    expect(result).toMatchObject({ id: 's-1' });
  });

  it('throws DatabaseError on error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: pgError() });
    await expect(SeasonLifecycleService.activateSeason('s-1')).rejects.toThrow(DatabaseError);
  });
});

// ─── archiveSeason ────────────────────────────────────────────────────────────

describe('SeasonLifecycleService.archiveSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('resolves on success', async () => {
    mockRpc.mockResolvedValue({ data: makeSeason(), error: null });
    const result = await SeasonLifecycleService.archiveSeason('s-1');
    expect(mockRpc).toHaveBeenCalledWith(
      'archive_season',
      expect.objectContaining({ p_season_id: 's-1' })
    );
    expect(result).not.toBeNull();
  });

  it('throws DatabaseError on error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: pgError() });
    await expect(SeasonLifecycleService.archiveSeason('s-1')).rejects.toThrow(DatabaseError);
  });
});

// ─── partialArchive / playoffs RPCs ───────────────────────────────────────────

describe('SeasonLifecycleService.activateSeasonWithPartialArchive', () => {
  beforeEach(() => vi.clearAllMocks());

  it('calls the RPC with p_new_season_id and returns the season', async () => {
    mockRpc.mockResolvedValue({ data: makeSeason(), error: null });
    const result = await SeasonLifecycleService.activateSeasonWithPartialArchive('s-1');
    expect(mockRpc).toHaveBeenCalledWith('activate_season_with_partial_archive', {
      p_new_season_id: 's-1',
    });
    expect(result).toMatchObject({ id: 's-1' });
  });

  it('throws DatabaseError on RPC error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: pgError() });
    await expect(SeasonLifecycleService.activateSeasonWithPartialArchive('s-1')).rejects.toThrow(
      DatabaseError
    );
  });
});

describe('SeasonLifecycleService.finalizePlayoffs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('passes all four params to the RPC mapped to p_* keys', async () => {
    mockRpc.mockResolvedValue({ data: makeSeason({ is_archived: true }), error: null });
    const result = await SeasonLifecycleService.finalizePlayoffs({
      seasonId: 's-1',
      championTeamId: 't-c',
      runnerUpTeamId: 't-r',
      thirdPlaceTeamId: 't-3',
    });
    expect(mockRpc).toHaveBeenCalledWith('finalize_playoffs', {
      p_season_id: 's-1',
      p_champion_team_id: 't-c',
      p_runner_up_team_id: 't-r',
      p_third_place_team_id: 't-3',
    });
    expect(result).toMatchObject({ is_archived: true });
  });

  it('coalesces missing optional team ids to null', async () => {
    mockRpc.mockResolvedValue({ data: makeSeason(), error: null });
    await SeasonLifecycleService.finalizePlayoffs({ seasonId: 's-1' });
    expect(mockRpc).toHaveBeenCalledWith('finalize_playoffs', {
      p_season_id: 's-1',
      p_champion_team_id: null,
      p_runner_up_team_id: null,
      p_third_place_team_id: null,
    });
  });

  it('throws DatabaseError on RPC error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: pgError() });
    await expect(SeasonLifecycleService.finalizePlayoffs({ seasonId: 's-1' })).rejects.toThrow(
      DatabaseError
    );
  });
});

describe('SeasonQueryService.fetchPlayoffActiveSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the playoffs-active season when exactly one exists', async () => {
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => Promise.resolve({ data: [makeSeason({ playoffs_active: true })], error: null }),
      }),
    });
    const result = await SeasonQueryService.fetchPlayoffActiveSeason();
    expect(result).toMatchObject({ id: 's-1' });
  });

  it('returns null when none', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
    });
    expect(await SeasonQueryService.fetchPlayoffActiveSeason()).toBeNull();
  });

  it('throws BusinessLogicError when more than one playoffs-active season', async () => {
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () =>
          Promise.resolve({
            data: [makeSeason({ id: 's-1' }), makeSeason({ id: 's-2' })],
            error: null,
          }),
      }),
    });
    await expect(SeasonQueryService.fetchPlayoffActiveSeason()).rejects.toThrow(BusinessLogicError);
  });

  it('throws DatabaseError on DB error', async () => {
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => Promise.resolve({ data: null, error: pgError() }) }),
    });
    await expect(SeasonQueryService.fetchPlayoffActiveSeason()).rejects.toThrow(DatabaseError);
  });
});
