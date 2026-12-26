import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

const mockRead = vi.fn<(table: string) => { data: unknown; error: unknown }>();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        or: () => query,
        eq: () => query,
        not: () => query,
        // The query itself is awaited, like the real one.
        then: (resolve: (value: unknown) => unknown) => resolve(mockRead(table)),
      };
      return query;
    },
  },
}));

import { fetchLastMeetings } from '../lastMeetings';

const spring = { id: 's-spring', name: 'Spring 2026', start_date: '2026-04-23' };
const fall = { id: 's-fall', name: 'Fall 2026', start_date: '2026-10-01' };

const regular = (opponent: string, date: string, season: { id: string }) => ({
  team1_id: 'me',
  team2_id: opponent,
  date,
  season_id: season.id,
});
/** The team is on the other side here, so both sides are read. */
const playoff = (opponent: string, season: typeof spring | null) => ({
  team1_id: opponent,
  team2_id: 'me',
  brackets: { seasons: season },
});

const setup = (rows: { matches?: unknown[]; archive?: unknown[]; playoffs?: unknown[] }) =>
  mockRead.mockImplementation((table) => ({
    data: {
      matches: rows.matches,
      matches_archive: rows.archive,
      playoff_matches: rows.playoffs,
    }[table],
    error: null,
  }));

describe('fetchLastMeetings', () => {
  beforeEach(() => mockRead.mockReset());

  it('gives the newest regular date, from the current season and the archive', async () => {
    setup({
      matches: [regular('a', '2026-10-22T22:30:00Z', fall)],
      archive: [
        regular('a', '2026-05-07T22:30:00Z', spring),
        regular('b', '2026-04-30T22:30:00Z', spring),
        regular('b', '2026-05-07T22:30:00Z', spring),
      ],
    });
    expect(Object.fromEntries(await fetchLastMeetings('me'))).toEqual({
      a: { date: '2026-10-22T22:30:00Z' },
      b: { date: '2026-05-07T22:30:00Z' },
    });
  });

  it('gives the playoff season when the playoffs came last', async () => {
    setup({
      archive: [
        regular('same-season', '2026-10-22T22:30:00Z', fall),
        regular('older-season', '2026-05-07T22:30:00Z', spring),
      ],
      playoffs: [
        playoff('same-season', fall),
        playoff('older-season', fall),
        playoff('only-playoffs', spring),
        playoff('only-playoffs', fall),
      ],
    });
    expect(Object.fromEntries(await fetchLastMeetings('me'))).toEqual({
      'same-season': { playoffSeason: 'Fall 2026' },
      'older-season': { playoffSeason: 'Fall 2026' },
      'only-playoffs': { playoffSeason: 'Fall 2026' },
    });
  });

  it('keeps the regular date when it is in a later season than the playoffs', async () => {
    setup({
      archive: [regular('a', '2026-10-01T22:30:00Z', fall)],
      playoffs: [playoff('a', spring)],
    });
    expect((await fetchLastMeetings('me')).get('a')).toEqual({ date: '2026-10-01T22:30:00Z' });
  });

  it('says nothing when a playoff match has no season', async () => {
    setup({
      archive: [regular('a', '2026-10-01T22:30:00Z', fall)],
      playoffs: [playoff('a', spring), playoff('a', null), playoff('a', fall)],
    });
    expect((await fetchLastMeetings('me')).has('a')).toBe(false);
  });

  it('throws when one of the reads fails', async () => {
    mockRead.mockImplementation((table) =>
      table === 'playoff_matches'
        ? { data: null, error: { message: 'boom', code: '500' } }
        : { data: [], error: null }
    );
    await expect(fetchLastMeetings('me')).rejects.toThrow(DatabaseError);
  });
});
