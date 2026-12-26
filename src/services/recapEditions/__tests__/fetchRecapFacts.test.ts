import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFrom, mockFetchRecapForWeek, mockFetchTrends } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockFetchRecapForWeek: vi.fn(),
  mockFetchTrends: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));
vi.mock('@/utils/logger', () => ({ errorLog: vi.fn(), warnLog: vi.fn(), dbLog: vi.fn() }));
vi.mock('@/services/weeklyRecap/WeeklyRecapService', () => ({
  WeeklyRecapService: { fetchRecapForWeek: mockFetchRecapForWeek },
}));
vi.mock('@/services/rankings/weeklyTrendsForWeek', () => ({
  fetchPowerScoreTrendsForWeek: mockFetchTrends,
}));

import type * as WeeklyTrendsForWeek from '@/services/rankings/weeklyTrendsForWeek';

import { canPublishFacts } from '../buildRecapFacts';
import { fetchRecapFacts } from '../fetchRecapFacts';

/** Every filter each table saw, so the test can assert on the bounds used. */
type Call = { table: string; filters: Array<[string, unknown, unknown]> };

let calls: Call[] = [];

const snapshotRow = (teamId: string, week: number) => ({
  team_id: teamId,
  division_id: 'd-1',
  power_score: week === 6 ? 70 : 60,
  sos: 0.5,
  match_wins: 4,
  match_losses: 2,
  game_wins: 9,
  game_losses: 5,
});

/** Results per table, in the order that table is queried. */
const setupSupabase = (queued: Record<string, unknown[]>) => {
  // Cloned so each query shifts from its own copy and a test can be re-run.
  // A genuine deep clone, unlike the JSON round trip in buildRecapFacts.test,
  // where surviving serialisation IS the assertion.
  const remaining: Record<string, unknown[]> = structuredClone(queued);

  mockFrom.mockImplementation((table: string) => {
    const call: Call = { table, filters: [] };
    calls.push(call);

    const result = (remaining[table] ?? []).shift() ?? { data: [], error: null, count: 0 };
    const query: Record<string, unknown> = {};
    const record =
      (name: string) =>
      (...args: unknown[]) => {
        call.filters.push([name, args[0], args[1]]);
        return query;
      };

    Object.assign(query, {
      select: record('select'),
      eq: record('eq'),
      in: record('in'),
      is: record('is'),
      not: record('not'),
      neq: record('neq'),
      lte: record('lte'),
      gte: record('gte'),
      lt: record('lt'),
      order: record('order'),
      maybeSingle: () => Promise.resolve(result),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve),
    });

    return query;
  });
};

const filterOn = (table: string, name: string, nth = 0) =>
  calls.filter((c) => c.table === table)[nth]?.filters.find((f) => f[0] === name);

/** Whether the nth query on a table applied a given filter, whatever its order. */
const hasFilter = (table: string, name: string, column: string, value: unknown, nth = 0) =>
  (calls.filter((c) => c.table === table)[nth]?.filters ?? []).some(
    (f) => f[0] === name && f[1] === column && f[2] === value
  );

beforeEach(() => {
  calls = [];
  vi.clearAllMocks();
  mockFetchRecapForWeek.mockResolvedValue({ upsets: [], hotStreaks: [], hasData: false });
  mockFetchTrends.mockResolvedValue({
    trends: [],
    currentWeek: 6,
    previousWeek: 5,
    basis: 'compared',
  });
});

describe('fetchRecapFacts', () => {
  const season = {
    data: { id: 's-1', name: 'Fall 2026', start_date: '2026-09-04' },
    error: null,
  };

  it('bounds the match read to the end of the week being graded', async () => {
    setupSupabase({
      seasons: [season],
      power_score_snapshots: [{ data: [snapshotRow('t-1', 6)], error: null }],
      v_team_details: [
        {
          data: [
            { team_id: 't-1', name: 'A', logo_url: null, image_url: null, division_id: 'd-1' },
          ],
          error: null,
        },
      ],
      divisions: [
        {
          data: [{ id: 'd-1', name: 'Competitive', display_division: 'Competitive' }],
          error: null,
        },
      ],
      matches: [
        { count: 0, error: null },
        { data: [], error: null },
      ],
    });

    const facts = await fetchRecapFacts('s-1', 6);

    // The second matches query is the one feeding sweep and clutch. Without an
    // upper bound a week 3 edition would be graded on week 8 form.
    const bound = filterOn('matches', 'lt', 1);
    expect(bound?.[1]).toBe('date');
    expect(bound?.[2]).toBe(facts.weekEndIso);
    expect(hasFilter('matches', 'eq', 'iscompleted', true, 1)).toBe(true);
    // Regular season only — a playoff result is not part of a week's grading.
    expect(hasFilter('matches', 'is', 'bracket_id', null, 1)).toBe(true);
  });

  it('reads the previous standings for the week actually compared against', async () => {
    // basis 'gap': week 5 has no snapshot, so week 4 was used.
    mockFetchTrends.mockResolvedValue({
      trends: [],
      currentWeek: 6,
      previousWeek: 4,
      basis: 'gap',
    });

    setupSupabase({
      seasons: [season],
      power_score_snapshots: [
        { data: [snapshotRow('t-1', 6)], error: null },
        { data: [snapshotRow('t-1', 4)], error: null },
      ],
      v_team_details: [
        {
          data: [
            { team_id: 't-1', name: 'A', logo_url: null, image_url: null, division_id: 'd-1' },
          ],
          error: null,
        },
        {
          data: [
            { team_id: 't-1', name: 'A', logo_url: null, image_url: null, division_id: 'd-1' },
          ],
          error: null,
        },
      ],
      divisions: [
        {
          data: [{ id: 'd-1', name: 'Competitive', display_division: 'Competitive' }],
          error: null,
        },
        {
          data: [{ id: 'd-1', name: 'Competitive', display_division: 'Competitive' }],
          error: null,
        },
      ],
      matches: [
        { count: 0, error: null },
        { data: [], error: null },
      ],
    });

    await fetchRecapFacts('s-1', 6);

    const weeksRead = calls
      .filter((c) => c.table === 'power_score_snapshots')
      .map((c) => c.filters.find((f) => f[1] === 'week_number')?.[2]);

    // Week 4, not week 5: the arrow has to agree with the power delta.
    expect(weeksRead).toEqual([6, 4]);
  });

  it('reads no previous standings when there is no week to compare with', async () => {
    mockFetchTrends.mockResolvedValue({
      trends: [],
      currentWeek: 1,
      previousWeek: null,
      basis: 'baseline',
    });

    setupSupabase({
      seasons: [season],
      power_score_snapshots: [{ data: [snapshotRow('t-1', 1)], error: null }],
      v_team_details: [
        {
          data: [
            { team_id: 't-1', name: 'A', logo_url: null, image_url: null, division_id: 'd-1' },
          ],
          error: null,
        },
      ],
      divisions: [
        {
          data: [{ id: 'd-1', name: 'Competitive', display_division: 'Competitive' }],
          error: null,
        },
      ],
      matches: [
        { count: 0, error: null },
        { data: [], error: null },
      ],
    });

    const facts = await fetchRecapFacts('s-1', 1);

    expect(calls.filter((c) => c.table === 'power_score_snapshots')).toHaveLength(1);
    expect(facts.powerRankings?.every((t) => t.previousRank === null)).toBe(true);
  });

  it("keeps a 'missing' week in the facts, reads no previous standings and blocks publishing", async () => {
    // Week 6 has snapshot rows, but none has a power score. The trends read calls
    // that week 'missing' and gives no comparison week.
    mockFetchTrends.mockResolvedValue({
      trends: [],
      currentWeek: 6,
      previousWeek: null,
      basis: 'missing',
    });

    setupSupabase({
      seasons: [season],
      power_score_snapshots: [
        { data: [{ ...snapshotRow('t-1', 6), power_score: null }], error: null },
      ],
      v_team_details: [
        {
          data: [
            { team_id: 't-1', name: 'A', logo_url: null, image_url: null, division_id: 'd-1' },
          ],
          error: null,
        },
      ],
      divisions: [
        {
          data: [{ id: 'd-1', name: 'Competitive', display_division: 'Competitive' }],
          error: null,
        },
      ],
      matches: [
        { count: 0, error: null },
        { data: [], error: null },
      ],
    });

    const facts = await fetchRecapFacts('s-1', 6);

    expect(facts.movers).toMatchObject({ basis: 'missing', previousWeek: null });
    // Only the week-6 standings read: there is no earlier week to read.
    expect(calls.filter((c) => c.table === 'power_score_snapshots')).toHaveLength(1);
    // The standings rows exist, but the admin must not be able to publish them.
    expect(facts.divisions.length).toBeGreaterThan(0);
    expect(canPublishFacts(facts)).toBe(false);
  });

  // One visibility rule for the whole edition. weeklyTrendsForWeek gates on the
  // team's division today, so a team moved to Hidden after the week ended used
  // to keep its rank and grade in the standings while vanishing from movers --
  // a published, frozen recap contradicting itself.
  it('drops a team whose division is Hidden today, even if it was not then', async () => {
    setupSupabase({
      seasons: [season],
      power_score_snapshots: [
        { data: [snapshotRow('t-1', 6), snapshotRow('t-2', 6)], error: null },
      ],
      v_team_details: [
        {
          data: [
            // t-1 still plays. t-2 has since been moved to the Hidden division,
            // though its snapshot still records the division it played in.
            { team_id: 't-1', name: 'A', logo_url: null, image_url: null, division_id: 'd-1' },
            { team_id: 't-2', name: 'B', logo_url: null, image_url: null, division_id: 'd-hidden' },
          ],
          error: null,
        },
      ],
      divisions: [
        {
          data: [
            { id: 'd-1', name: 'Competitive', display_division: 'Competitive' },
            { id: 'd-hidden', name: 'Hidden', display_division: 'Hidden' },
          ],
          error: null,
        },
      ],
      matches: [
        { count: 0, error: null },
        { data: [], error: null },
      ],
    });

    const facts = await fetchRecapFacts('s-1', 6);

    const ranked = facts.powerRankings?.map((t) => t.teamId) ?? [];
    expect(ranked).toContain('t-1');
    expect(ranked).not.toContain('t-2');
  });

  // The other direction: a team Hidden when the snapshot was taken, restored
  // since. Its snapshot names the Hidden division, which has no visible name,
  // and it used to get its own standings table titled "Division".
  it('names the division of a team that was Hidden then but is back today', async () => {
    setupSupabase({
      seasons: [season],
      power_score_snapshots: [
        {
          data: [snapshotRow('t-1', 6), { ...snapshotRow('t-2', 6), division_id: 'd-hidden' }],
          error: null,
        },
      ],
      v_team_details: [
        {
          data: [
            { team_id: 't-1', name: 'A', logo_url: null, image_url: null, division_id: 'd-1' },
            { team_id: 't-2', name: 'B', logo_url: null, image_url: null, division_id: 'd-1' },
          ],
          error: null,
        },
      ],
      divisions: [
        {
          data: [
            { id: 'd-1', name: 'Competitive', display_division: 'Competitive' },
            { id: 'd-hidden', name: 'Hidden', display_division: 'Hidden' },
          ],
          error: null,
        },
      ],
      matches: [
        { count: 0, error: null },
        { data: [], error: null },
      ],
    });

    const facts = await fetchRecapFacts('s-1', 6);

    expect(facts.divisions.map((d) => d.divisionName)).toEqual(['Competitive']);
    expect(facts.divisions[0].standings.map((row) => row.teamId).sort()).toEqual(['t-1', 't-2']);
  });

  it('asks the recap and the streaks for the same week it is building', async () => {
    setupSupabase({
      seasons: [season],
      power_score_snapshots: [{ data: [], error: null }],
      matches: [
        { count: 0, error: null },
        { data: [], error: null },
      ],
    });

    await fetchRecapFacts('s-1', 6);

    expect(mockFetchRecapForWeek).toHaveBeenCalledWith(
      expect.objectContaining({ seasonId: 's-1', weekNumber: 6, seasonStartDate: '2026-09-04' })
    );
    expect(mockFetchTrends).toHaveBeenCalledWith('s-1', 6);
  });

  it('throws rather than returning an empty edition when the season is missing', async () => {
    setupSupabase({ seasons: [{ data: null, error: null }] });
    await expect(fetchRecapFacts('s-nope', 6)).rejects.toThrow();
  });

  it('throws rather than publishing a half-read week when a query fails', async () => {
    setupSupabase({
      seasons: [season],
      power_score_snapshots: [{ data: null, error: { message: 'boom', code: '42P01' } }],
      matches: [
        { count: 0, error: null },
        { data: [], error: null },
      ],
    });

    await expect(fetchRecapFacts('s-1', 6)).rejects.toThrow();
  });
});

// The whole edition for a week with a team that has no division. The trends read
// is the real one here, so the ranks and the movement come from the same rules.
describe('fetchRecapFacts, a team with no division', () => {
  const ok = (data: unknown) => ({ data, error: null });

  const DIVISIONS = [
    { id: 'd-comp', name: 'Competitive', display_division: 'Competitive' },
    { id: 'd-rec', name: 'Recreational', display_division: 'Recreational' },
    { id: 'd-hidden', name: 'Hidden', display_division: 'Hidden' },
  ];

  type WeekRow = { team_id: string; division_id: string | null; power_score: number };
  const row = (teamId: string, divisionId: string | null, score: number): WeekRow => ({
    ...snapshotRow(teamId, 6),
    division_id: divisionId,
    power_score: score,
  });

  /** Teams that score high and must still be left out, in both weeks. */
  const EXCLUDED = [
    // Hidden today, though its snapshot still names a real division.
    row('t-hidden', 'd-comp', 99),
    // No row in v_team_details.
    row('t-missing', 'd-comp', 98),
    // A division id that no longer exists.
    row('t-unknown', 'd-deleted', 97),
  ];

  const WEEK_5 = [row('A', 'd-comp', 70), row('U', null, 55), row('B', 'd-rec', 62), ...EXCLUDED];
  const WEEK_6 = [row('A', 'd-comp', 70), row('U', null, 65), row('B', 'd-rec', 60), ...EXCLUDED];

  const teamRow = (teamId: string, divisionId: string | null, divisionname: string) => ({
    team_id: teamId,
    name: teamId,
    logo_url: null,
    image_url: null,
    division_id: divisionId,
    divisionname,
  });
  const TEAMS = [
    teamRow('A', 'd-comp', 'Competitive'),
    // v_team_details names a team with no division "Recreational".
    teamRow('U', null, 'Recreational'),
    teamRow('B', 'd-rec', 'Recreational'),
    teamRow('t-hidden', 'd-hidden', 'Hidden'),
    teamRow('t-unknown', 'd-deleted', 'Recreational'),
  ];

  /** Answers by table and week, so the order of the reads does not matter. */
  const setupWeeks = (weeks: Record<number, WeekRow[]>) => {
    mockFrom.mockImplementation((table: string) => {
      let week: number | null = null;
      let selected = '';
      let onlyVisible = false;
      let head = false;

      const answer = () => {
        switch (table) {
          case 'seasons':
            return ok({ id: 's-1', name: 'Fall 2026', start_date: '2026-09-04' });
          case 'power_score_snapshots':
            return selected === 'week_number'
              ? ok(
                  Object.keys(weeks)
                    .map(Number)
                    .sort((a, b) => b - a)
                    .map((week_number) => ({ week_number }))
                )
              : ok(week === null ? [] : weeks[week]);
          case 'v_team_details':
            return ok(TEAMS);
          case 'divisions':
            return ok(
              onlyVisible ? DIVISIONS.filter((d) => d.display_division !== 'Hidden') : DIVISIONS
            );
          default:
            return head ? { count: 0, error: null } : ok([]);
        }
      };

      const query: Record<string, unknown> = {};
      const chain = () => query;
      Object.assign(query, {
        select: (columns: string, options?: { head?: boolean }) => {
          selected = columns;
          head = options?.head === true;
          return query;
        },
        eq: (column: string, value: unknown) => {
          if (column === 'week_number') week = value as number;
          return query;
        },
        neq: () => {
          onlyVisible = true;
          return query;
        },
        in: chain,
        is: chain,
        not: chain,
        gte: chain,
        lt: chain,
        lte: chain,
        order: chain,
        maybeSingle: () => Promise.resolve(answer()),
        then: (resolve: (v: unknown) => unknown) => Promise.resolve(answer()).then(resolve),
      });
      return query;
    });
  };

  beforeEach(async () => {
    const actual = await vi.importActual<typeof WeeklyTrendsForWeek>(
      '@/services/rankings/weeklyTrendsForWeek'
    );
    mockFetchTrends.mockImplementation(actual.fetchPowerScoreTrendsForWeek);
  });

  const ranking = (facts: Awaited<ReturnType<typeof fetchRecapFacts>>) =>
    (facts.powerRankings ?? []).map(({ teamId, rank, previousRank, delta, division }) => ({
      teamId,
      rank,
      previousRank,
      delta,
      division,
    }));
  const tables = (facts: Awaited<ReturnType<typeof fetchRecapFacts>>) =>
    facts.divisions.map((d) => [d.divisionName, d.standings.map((r) => r.teamId)]);

  it('ranks it once, with its movement, and puts it in no division table', async () => {
    setupWeeks({ 5: WEEK_5, 6: WEEK_6 });

    const facts = await fetchRecapFacts('s-1', 6);

    expect(ranking(facts)).toEqual([
      { teamId: 'A', rank: 1, previousRank: 1, delta: 0, division: 'Competitive' },
      { teamId: 'U', rank: 2, previousRank: 3, delta: 10, division: '' },
      { teamId: 'B', rank: 3, previousRank: 2, delta: -2, division: 'Recreational' },
    ]);
    expect(tables(facts)).toEqual([
      ['Competitive', ['A']],
      ['Recreational', ['B']],
    ]);
    // The biggest riser, so it is Team of the Week, with no made-up division.
    expect(facts.teamOfTheWeek).toMatchObject({ teamId: 'U', delta: 10, division: '' });
    expect(facts.movers.faller?.teamId).toBe('B');
  });

  it('shows no arrow and no movement when it was absent the week before', async () => {
    setupWeeks({ 5: WEEK_5.filter((r) => r.team_id !== 'U'), 6: WEEK_6 });

    const facts = await fetchRecapFacts('s-1', 6);

    expect(ranking(facts)[1]).toEqual({
      teamId: 'U',
      rank: 2,
      previousRank: null,
      delta: null,
      division: '',
    });
    expect(facts.teamOfTheWeek).toBeNull();
  });

  it('keeps it in the division it played in that week', async () => {
    const placed = (rows: WeekRow[]) =>
      rows.map((r) => (r.team_id === 'U' ? { ...r, division_id: 'd-comp' } : r));
    setupWeeks({ 5: placed(WEEK_5), 6: placed(WEEK_6) });

    const facts = await fetchRecapFacts('s-1', 6);

    expect(tables(facts)).toEqual([
      ['Competitive', ['A', 'U']],
      ['Recreational', ['B']],
    ]);
    expect(ranking(facts)[1]).toMatchObject({ teamId: 'U', rank: 2, division: 'Competitive' });
  });

  it('ranks it, in no table, when it was Hidden that week', async () => {
    const wasHidden = (rows: WeekRow[]) =>
      rows.map((r) => (r.team_id === 'U' ? { ...r, division_id: 'd-hidden' } : r));
    setupWeeks({ 5: wasHidden(WEEK_5), 6: wasHidden(WEEK_6) });

    const facts = await fetchRecapFacts('s-1', 6);

    expect(ranking(facts)[1]).toMatchObject({ teamId: 'U', rank: 2, division: '' });
    expect(tables(facts)).toEqual([
      ['Competitive', ['A']],
      ['Recreational', ['B']],
    ]);
  });
});
