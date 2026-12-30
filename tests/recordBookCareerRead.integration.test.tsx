import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { invalidateMatchRelatedQueries } from '@/hooks/matches/utils/queryCacheUtils';
import { clearDivisionWeightsCache } from '@/services/divisionWeightsCache';
import type { Team } from '@/types';

/**
 * The Record Book's Most career wins reads the Standings career table's
 * career read (useCareerRankings tableOnly), not the full one. The book has
 * already read every archived match itself; the full career read would read
 * them all again, plus the archived divisions and the rating view, for
 * numbers the record does not use.
 *
 * Real hooks and services; the Supabase mock keeps only the columns a read
 * selects and records every read.
 */

type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  reads: [] as { table: string; columns: string }[],
  pages: {} as Record<string, number>,
  teams: [] as unknown[],
  teamListReads: 0,
}));

/** The top-level keys a select string asks for: `a, b:c!d(e), f(g)` → a, b, f. */
const selectedKeys = (columns: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of columns) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const head = part.split('(')[0];
      return (head.includes(':') ? head.split(':')[0] : head.split('!')[0]).trim();
    });
};

vi.mock('@/integrations/supabase/client', () => {
  const from = (table: string) => ({
    select: (columns: string) => {
      db.reads.push({ table, columns: columns.replace(/\s+/g, ' ').trim() });
      const keys = selectedKeys(columns);
      const filters: ((row: Row) => boolean)[] = [];
      const rows = () =>
        (db.tables[table] ?? [])
          .filter((row) => filters.every((keep) => keep(row)))
          .map((row) => Object.fromEntries(keys.map((key) => [key, row[key] ?? null])));
      const chain = {
        in: (column: string, values: unknown[]) => {
          filters.push((row) => values.includes(row[column]));
          return chain;
        },
        eq: (column: string, value: unknown) => {
          filters.push((row) => row[column] === value);
          return chain;
        },
        // Only `.not(column, 'is', null)` is used.
        not: (column: string) => {
          filters.push((row) => row[column] != null);
          return chain;
        },
        // The fixtures are already in each read's order.
        order: () => chain,
        range: (start: number, end: number) => {
          db.pages[table] = (db.pages[table] ?? 0) + 1;
          return Promise.resolve({ data: rows().slice(start, end + 1), error: null });
        },
        maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
        then: (
          resolve: (value: { data: Row[]; error: null }) => unknown,
          reject?: (reason: unknown) => unknown
        ) => Promise.resolve({ data: rows(), error: null }).then(resolve, reject),
      };
      return chain;
    },
  });
  return { supabase: { from } };
});

vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamsWithOptions: () => {
    db.teamListReads++;
    return Promise.resolve(db.teams);
  },
}));

vi.mock('@/utils/logger', () => ({
  cacheLog: vi.fn(),
  debugLog: vi.fn(),
  errorLog: vi.fn(),
  teamLog: vi.fn(),
  warnLog: vi.fn(),
}));

import { useRecordBook } from '@/hooks/history/useRecordBook';
import { useCareerRankings } from '@/hooks/useCareerRankings';

// ─── The league ──────────────────────────────────────────────────────────────
//
// Spring 2025 is archived; Fall 2025 is the active season. Ghosts (H) won the
// 2025 title, then dropped out and were moved to Hidden. Aces (A) catch them
// this season: 7 archived wins, one regular-season win (one tie does not
// count) and one playoff win. So Most career wins is a tie at 9, and the
// holder who dropped out still counts.

const team = (id: string, name: string, divisionName: string): Team =>
  ({
    id,
    name,
    divisionName,
    logoUrl: `${id}.png`,
    imageUrl: null,
    wins: 0,
    losses: 0,
    game_wins: 0,
    game_losses: 0,
    power_score: null,
    career_power_score: null,
  }) as unknown as Team;

const WEIGHTS: Record<string, number> = {
  Competitive: 1,
  Intermediate: 0.7,
  Recreational: 0.35,
  Hidden: 0.6,
};

const seasonRow = (teamId: string, seasonId: string, w: number, l: number, extra: Row = {}) => ({
  team_id: teamId,
  season_id: seasonId,
  match_wins: w,
  match_losses: l,
  game_wins: w * 2,
  game_losses: l * 2,
  champion: false,
  runner_up: false,
  playoff_rank: null,
  sos: 0.6,
  division_name: 'Competitive',
  power_score: w / Math.max(1, w + l),
  career_power_score: w / Math.max(1, w + l),
  seasons:
    seasonId === 'S1'
      ? { name: 'Spring 2025', start_date: '2025-03-01' }
      : { name: 'Fall 2025', start_date: '2025-09-01' },
  ...extra,
});

/** Games won by `side` in a best of three: 2 for the winner, 1 each in a tie. */
const gamesWon = (side: string, winner: string | null) => {
  if (winner === null) return 1;
  return winner === side ? 2 : 0;
};

/** A regular-season match; a tie when `winner` is null. */
const regular = (
  id: string,
  seasonId: string,
  t1: string,
  t2: string,
  winner: string | null,
  completed = true
) => {
  let loser: string | null = null;
  if (winner !== null) loser = winner === t1 ? t2 : t1;
  return {
    id,
    season_id: seasonId,
    date: `${seasonId === 'S1' ? '2025-04' : '2025-10'}-${id.slice(-2)}T23:00:00Z`,
    team1_id: t1,
    team2_id: t2,
    winner_id: winner,
    loser_id: loser,
    team1_game_wins: gamesWon(t1, winner),
    team2_game_wins: gamesWon(t2, winner),
    iscompleted: completed,
  };
};

const buildLeague = () => {
  const teams = [
    team('A', 'Aces', 'Competitive'),
    team('B', 'Bag Daddies', 'Intermediate'),
    team('H', 'Ghosts', 'Hidden'),
  ];
  db.teams = teams;
  db.tables = {
    seasons: [
      {
        id: 'S1',
        name: 'Spring 2025',
        start_date: '2025-03-01',
        end_date: '2025-06-01',
        is_active: false,
        playoffs_active: false,
      },
      {
        id: 'S2',
        name: 'Fall 2025',
        start_date: '2025-09-01',
        end_date: null,
        is_active: true,
        playoffs_active: false,
      },
    ],
    teams: teams.map((t) => ({
      id: t.id,
      name: t.name,
      logo_url: t.logoUrl,
      image_url: null,
      divisions: { division_weight: WEIGHTS[t.divisionName as string] },
    })),
    divisions: Object.entries(WEIGHTS).map(([name, weight]) => ({
      id: `d-${name}`,
      name,
      division_weight: weight,
    })),
    team_season_stats: [
      seasonRow('A', 'S1', 7, 3),
      seasonRow('B', 'S1', 2, 8),
      seasonRow('H', 'S1', 9, 1, { champion: true, playoff_rank: 1 }),
      // The active season's stored row is stale on purpose: career counts the
      // live matches instead, so these 5 wins must not count.
      seasonRow('A', 'S2', 5, 0),
    ],
    matches: [
      regular('m-s2-01', 'S2', 'A', 'B', 'A'),
      regular('m-s2-02', 'S2', 'B', 'A', null), // a tie
      regular('m-s2-03', 'S2', 'A', 'H', null, false), // not played yet
    ],
    matches_archive: [
      regular('a-s1-01', 'S1', 'H', 'A', 'H'),
      regular('a-s1-02', 'S1', 'A', 'B', 'A'),
      regular('a-s1-03', 'S1', 'H', 'B', 'H'),
    ],
    playoff_matches: [
      // Spring 2025's final: already in that season's stored row.
      {
        id: 'p1',
        bracket_id: 'BR1',
        round: 1,
        position: 1,
        match_type: 'finals',
        team1_id: 'H',
        team2_id: 'A',
        winner_id: 'H',
        loser_id: 'A',
        team1_score: 2,
        team2_score: 1,
      },
      // This season's playoffs: counted live.
      {
        id: 'p2',
        bracket_id: 'BR2',
        round: 1,
        position: 1,
        match_type: 'winners',
        team1_id: 'A',
        team2_id: 'B',
        winner_id: 'A',
        loser_id: 'B',
        team1_score: 2,
        team2_score: 1,
      },
    ],
    brackets: [
      {
        id: 'BR1',
        season_id: 'S1',
        divisions: { division_weight: 1, display_division: 'Competitive' },
      },
      {
        id: 'BR2',
        season_id: 'S2',
        divisions: { division_weight: 1, display_division: 'Competitive' },
      },
    ],
  };
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

let queryClient: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const openBook = async () => {
  const hook = renderHook(() => useRecordBook(true), { wrapper });
  await waitFor(() => expect(hook.result.current.book?.careerWins).toBeTruthy(), {
    timeout: 5000,
  });
  return hook;
};

const careerKeys = () =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey: ['careerRankings'] })
    .map((query) => query.queryKey);

const readsOf = (table: string) => db.reads.filter((read) => read.table === table);

/** The Record Book's own select of matches and matches_archive. */
const BOOK_MATCH_COLUMNS =
  'id, season_id, date, team1_id, team2_id, winner_id, team1_game_wins, team2_game_wins';

beforeEach(() => {
  // The app's default freshness (App.tsx), so a second hook on the team list
  // shares it instead of reading it again.
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: 5 * 60 * 1000 } },
  });
  db.reads = [];
  db.pages = {};
  db.teamListReads = 0;
  clearDivisionWeightsCache();
  buildLeague();
});

describe('Record Book career wins: the Standings career table read', () => {
  it('reads no matches while it is not enabled (only the shared team list loads)', async () => {
    renderHook(() => useRecordBook(false), { wrapper });

    // (On the page the hook is not even called while the panel is closed:
    // RecordBookSection.test.tsx.) The team list is shared and always loads;
    // nothing else reads, even once it has arrived.
    await waitFor(() => expect(db.teamListReads).toBe(1));
    expect(db.reads).toEqual([]);
    expect(queryClient.getQueryState(['careerRankings', 'table'])).toMatchObject({
      fetchStatus: 'idle',
      dataUpdatedAt: 0,
    });
  });

  it('counts a tie at 9, the Hidden holder, the live season and its playoffs', async () => {
    const { result } = await openBook();

    expect(result.current.book?.careerWins).toEqual({
      value: 9,
      holders: [
        { teamId: 'A', teamName: 'Aces', hasPage: true, logoUrl: 'A.png', losses: 3 },
        { teamId: 'H', teamName: 'Ghosts', hasPage: true, logoUrl: 'H.png', losses: 1 },
      ],
    });
    expect(result.current.careerError).toBe(false);
  });

  it('uses the table key and reads the archived matches once, for the book only', async () => {
    await openBook();

    expect(careerKeys()).toEqual([['careerRankings', 'table']]);
    // One request of two windows, the book's own (the full career read would
    // send two more).
    expect(db.pages.matches_archive).toBe(2);
    expect(readsOf('matches_archive').every((read) => read.columns === BOOK_MATCH_COLUMNS)).toBe(
      true
    );
    // Nothing the record does not use.
    expect(readsOf('team_details_archive')).toEqual([]);
    expect(readsOf('v_power_score_team_matches_rated')).toEqual([]);
    expect(readsOf('matches').some((read) => read.columns.includes('divisions'))).toBe(false);
    expect(db.teamListReads).toBe(1);
  });

  it('after the Standings career table loaded, opening the book reads no career data again', async () => {
    const standings = renderHook(
      () => useCareerRankings({ includeHidden: true, enabled: true, tableOnly: true }),
      { wrapper }
    );
    await waitFor(() => expect(standings.result.current.data).toBeDefined(), { timeout: 5000 });
    const careerReads = new Set(db.reads.map((read) => `${read.table}|${read.columns}`));
    const before = db.reads.length;

    await openBook();

    const newReads = db.reads.slice(before).map((read) => `${read.table}|${read.columns}`);
    expect(newReads.length).toBeGreaterThan(0); // the book's own reads
    expect(newReads.filter((read) => careerReads.has(read))).toEqual([]);
    expect(careerKeys()).toEqual([['careerRankings', 'table']]);
    expect(db.teamListReads).toBe(1);
  });

  it('a corrected score changes the record once the save marks it stale', async () => {
    const { result } = await openBook();
    expect(result.current.book?.careerWins?.holders.map((holder) => holder.teamId)).toEqual([
      'A',
      'H',
    ]);

    // An admin corrects this season's A-B result: Bag Daddies won it.
    db.tables.matches[0] = regular('m-s2-01', 'S2', 'A', 'B', 'B');
    await act(() => invalidateMatchRelatedQueries(queryClient));

    await waitFor(() =>
      expect(result.current.book?.careerWins).toEqual({
        value: 9,
        holders: [{ teamId: 'H', teamName: 'Ghosts', hasPage: true, logoUrl: 'H.png', losses: 1 }],
      })
    );
    expect(careerKeys()).toEqual([['careerRankings', 'table']]);
  });
});
