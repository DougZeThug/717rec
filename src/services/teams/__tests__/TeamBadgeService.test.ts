import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

// ─── Supabase mock ────────────────────────────────────────────────────────────

const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

vi.mock('@/utils/logger', () => ({
  errorLog: vi.fn(),
  warnLog: vi.fn(),
  dbLog: vi.fn(),
  teamLog: vi.fn(),
}));

// Import after mocks
import { fetchAllTeamBadges, fetchTeamBadges } from '../TeamBadgeService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pgError = (msg = 'query failed') => ({
  message: msg,
  code: '42P01',
  details: null,
  hint: null,
  name: 'PostgrestError',
});

const makeBadge = (overrides: Record<string, unknown> = {}) => ({
  id: 'badge-1',
  team_id: 'team-1',
  badge_type: 'kingslayer',
  season_id: 'season-1',
  awarded_at: '2026-04-01T00:00:00Z',
  metadata: {},
  is_active: true,
  created_at: '2026-04-01T00:00:00Z',
  ...overrides,
});

// .select().eq().or().order(); records the .or() filter.
const mockOr = vi.fn();
const eqOrOrderChain = (result: { data: unknown; error: unknown }) => ({
  select: () => ({
    eq: () => ({
      or: (filter: string) => {
        mockOr(filter);
        return { order: () => Promise.resolve(result) };
      },
    }),
  }),
});

// .select().or().order(); records the .or() filter.
const orOrderChain = (result: { data: unknown; error: unknown }) => ({
  select: () => ({
    or: (filter: string) => {
      mockOr(filter);
      return { order: () => Promise.resolve(result) };
    },
  }),
});

// ─── fetchTeamBadges ──────────────────────────────────────────────────────────

describe('fetchTeamBadges', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns active badges for team on success', async () => {
    mockFrom.mockReturnValue(eqOrOrderChain({ data: [makeBadge()], error: null }));
    const result = await fetchTeamBadges('team-1');
    expect(result).toHaveLength(1);
    expect(result[0].badge_type).toBe('kingslayer');
    expect(mockFrom).toHaveBeenCalledWith('team_badge_events');
  });

  it('also reads inactive championship badges, so every title shows', async () => {
    mockFrom.mockReturnValue(
      eqOrOrderChain({
        data: [makeBadge({ badge_type: 'competitive_champion', is_active: false })],
        error: null,
      })
    );
    const result = await fetchTeamBadges('team-1');
    expect(result).toHaveLength(1);
    expect(mockOr).toHaveBeenCalledWith(
      'is_active.eq.true,badge_type.in.(recreational_champion,intermediate_champion,competitive_champion)'
    );
  });

  it('returns empty array when no badges', async () => {
    mockFrom.mockReturnValue(eqOrOrderChain({ data: null, error: null }));
    expect(await fetchTeamBadges('team-1')).toEqual([]);
  });

  // The seals are ordered by season, so the season's start date comes along,
  // and each seal names its season, so the season's name comes along too.
  it('carries the season start date and name, or null when the badge has no season', async () => {
    const select = vi.fn();
    const chain = eqOrOrderChain({
      data: [
        makeBadge({ seasons: { start_date: '2026-03-05', name: 'Spring 2026' } }),
        makeBadge({ id: 'b2', season_id: null, seasons: null }),
      ],
      error: null,
    });
    mockFrom.mockReturnValue({
      select: (columns: string) => {
        select(columns);
        return chain.select();
      },
    });
    const result = await fetchTeamBadges('team-1');
    expect(select).toHaveBeenCalledWith(expect.stringContaining('seasons(start_date, name)'));
    expect(result.map((badge) => badge.season_start_date)).toEqual(['2026-03-05', null]);
    expect(result.map((badge) => badge.season_name)).toEqual(['Spring 2026', null]);
    expect(result[0]).not.toHaveProperty('seasons');
  });

  it('throws DatabaseError on Supabase error', async () => {
    mockFrom.mockReturnValue(eqOrOrderChain({ data: null, error: pgError() }));
    await expect(fetchTeamBadges('team-1')).rejects.toThrow(DatabaseError);
  });
});

// ─── fetchAllTeamBadges ───────────────────────────────────────────────────────

describe('fetchAllTeamBadges', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns all active badges', async () => {
    mockFrom.mockReturnValue(
      orOrderChain({
        data: [makeBadge(), makeBadge({ id: 'b2', team_id: 'team-2' })],
        error: null,
      })
    );
    const result = await fetchAllTeamBadges();
    expect(result).toHaveLength(2);
  });

  it('also reads inactive championship badges, so Standings and Home show every title', async () => {
    mockFrom.mockReturnValue(
      orOrderChain({
        data: [makeBadge({ badge_type: 'competitive_champion', is_active: false })],
        error: null,
      })
    );
    const result = await fetchAllTeamBadges();
    expect(mockOr).toHaveBeenCalledWith(
      'is_active.eq.true,badge_type.in.(recreational_champion,intermediate_champion,competitive_champion)'
    );
    expect(result).toHaveLength(1);
    expect(result[0].badge_type).toBe('competitive_champion');
    expect(result[0].is_active).toBe(false);
  });

  it('returns empty array when no badges', async () => {
    mockFrom.mockReturnValue(orOrderChain({ data: null, error: null }));
    expect(await fetchAllTeamBadges()).toEqual([]);
  });

  it('throws DatabaseError on error', async () => {
    mockFrom.mockReturnValue(orOrderChain({ data: null, error: pgError() }));
    await expect(fetchAllTeamBadges()).rejects.toThrow(DatabaseError);
  });
});
