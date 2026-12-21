import { beforeEach, describe, expect, it, vi } from 'vitest';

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
import {
  fetchPowerScoreTrends,
  fetchWeeklyPowerScoreTrends,
  pickWeeklyPowerScoreTrends,
} from '../RankingTrendsService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pgError = (message = 'query failed', code = '42P01') => ({
  message,
  code,
  details: null,
  hint: null,
  name: 'PostgrestError',
});

type Result = { data: unknown; error: unknown | null };

/**
 * Creates a chainable, thenable query object that mirrors the Supabase
 * PostgREST builder. Every filter method returns the same chain, and the
 * chain can be awaited directly OR terminated with '.single()'.
 */
const makeChain = (result: Result) => {
  const chain: Record<string, unknown> & PromiseLike<unknown> = {
    select: () => chain,
    order: () => chain,
    eq: () => chain,
    lt: () => chain,
    in: () => chain,
    neq: () => chain,
    not: () => chain,
    limit: () => chain,
    // Like PostgREST: .single() needs exactly one row. Zero rows (null) or an
    // array of rows is a PGRST116 error. .maybeSingle() resolves zero rows to
    // { data: null, error: null }.
    single: () => {
      const noRow = result.data === null && result.error === null;
      const manyRows = Array.isArray(result.data);
      return Promise.resolve(
        noRow || manyRows
          ? {
              data: null,
              error: pgError('JSON object requested, multiple (or no) rows returned', 'PGRST116'),
            }
          : result
      );
    },
    maybeSingle: () => Promise.resolve(result),
    then: ((
      onFulfilled?: ((value: unknown) => unknown) | null,
      onRejected?: ((reason: unknown) => unknown) | null
    ) => Promise.resolve(result).then(onFulfilled, onRejected)) as PromiseLike<unknown>['then'],
    catch: (onRejected?: ((reason: unknown) => unknown) | null) =>
      Promise.resolve(result).catch(onRejected),
  };
  return chain;
};

/**
 * Per-table queue of results. Each call to 'supabase.from(table)' pops the
 * next queued result for that table. Falls back to '{data:null, error:null}'
 * if the queue is exhausted.
 */
const queues = new Map<string, Result[]>();

const queueResult = (table: string, result: Result) => {
  const queue = queues.get(table) ?? [];
  queue.push(result);
  queues.set(table, queue);
};

const resetQueues = () => {
  queues.clear();
};

// ─── fetchPowerScoreTrends ───────────────────────────────────────────────────

describe('fetchPowerScoreTrends', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetQueues();
    mockFrom.mockImplementation((table: string) => {
      const queue = queues.get(table);
      const next =
        queue && queue.length > 0
          ? (queue.shift() ?? { data: null, error: null })
          : { data: null, error: null };
      return makeChain(next);
    });
  });

  it('returns [] when no active season exists', async () => {
    queueResult('seasons', { data: null, error: null });

    const result = await fetchPowerScoreTrends();

    expect(result).toEqual([]);
  });

  it('returns [] when there is no previous season', async () => {
    queueResult('seasons', { data: { id: 's1', start_date: '2025-01-01' }, error: null }); // active season
    queueResult('seasons', { data: null, error: null }); // no previous season

    const result = await fetchPowerScoreTrends();

    expect(result).toEqual([]);
  });

  it('rejects when current season query has an error', async () => {
    queueResult('seasons', { data: { id: 's1', start_date: '2025-01-01' }, error: null });
    queueResult('seasons', {
      data: { id: 's1', start_date: '2024-01-01' },
      error: null,
    });
    queueResult('v_team_details', { data: null, error: pgError('current fetch failed') });

    await expect(fetchPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch current team power scores for trends: current fetch failed'
    );
  });

  it('rejects when previous season stats query has an error', async () => {
    queueResult('seasons', { data: { id: 's2', start_date: '2025-01-01' }, error: null });
    queueResult('seasons', {
      data: { id: 's1', start_date: '2024-01-01' },
      error: null,
    });
    queueResult('v_team_details', { data: [], error: null });
    queueResult('team_season_stats', { data: null, error: pgError('previous fetch failed') });

    await expect(fetchPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch previous team power scores for trends: previous fetch failed'
    );
  });

  it('returns trend rows on full success', async () => {
    queueResult('seasons', { data: { id: 's2', start_date: '2025-01-01' }, error: null });
    queueResult('seasons', {
      data: { id: 's1', start_date: '2024-01-01' },
      error: null,
    });
    queueResult('v_team_details', {
      data: [
        {
          team_id: 't1',
          name: 'Alpha',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
          power_score: 90,
        },
      ],
      error: null,
    });
    queueResult('team_season_stats', {
      data: [{ team_id: 't1', power_score: 0.7 }],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });

    const result = await fetchPowerScoreTrends();

    expect(result).toHaveLength(1);
    expect(result[0].teamId).toBe('t1');
    expect(result[0].currentScore).toBe(90);
    expect(result[0].previousScore).toBe(70);
    expect(result[0].delta).toBe(20);
  });

  it('respects the limit parameter', async () => {
    queueResult('seasons', { data: { id: 's2', start_date: '2025-01-01' }, error: null });
    queueResult('seasons', {
      data: { id: 's1', start_date: '2024-01-01' },
      error: null,
    });
    queueResult('v_team_details', {
      data: [
        {
          team_id: 't1',
          name: 'Alpha',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
          power_score: 90,
        },
        {
          team_id: 't2',
          name: 'Beta',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
          power_score: 85,
        },
        {
          team_id: 't3',
          name: 'Gamma',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
          power_score: 80,
        },
      ],
      error: null,
    });
    queueResult('team_season_stats', {
      data: [
        { team_id: 't1', power_score: 0.7 },
        { team_id: 't2', power_score: 0.75 },
        { team_id: 't3', power_score: 0.78 },
      ],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });

    const result = await fetchPowerScoreTrends('up', 2);

    expect(result).toHaveLength(2);
  });

  it('filters out negative deltas when direction is up', async () => {
    queueResult('seasons', { data: { id: 's2', start_date: '2025-01-01' }, error: null });
    queueResult('seasons', {
      data: { id: 's1', start_date: '2024-01-01' },
      error: null,
    });
    queueResult('v_team_details', {
      data: [
        {
          team_id: 't1',
          name: 'Alpha',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
          power_score: 60,
        },
        {
          team_id: 't2',
          name: 'Beta',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
          power_score: 55,
        },
      ],
      error: null,
    });
    queueResult('team_season_stats', {
      data: [
        { team_id: 't1', power_score: 0.7 },
        { team_id: 't2', power_score: 0.6 },
      ],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });

    const result = await fetchPowerScoreTrends('up');

    expect(result).toEqual([]);
  });

  it('filters out positive deltas when direction is down', async () => {
    queueResult('seasons', { data: { id: 's2', start_date: '2025-01-01' }, error: null });
    queueResult('seasons', {
      data: { id: 's1', start_date: '2024-01-01' },
      error: null,
    });
    queueResult('v_team_details', {
      data: [
        {
          team_id: 't1',
          name: 'Alpha',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
          power_score: 80,
        },
      ],
      error: null,
    });
    queueResult('team_season_stats', {
      data: [{ team_id: 't1', power_score: 0.7 }],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });

    const result = await fetchPowerScoreTrends('down');

    expect(result).toEqual([]);
  });

  const team = (id: string, divisionId: string | null, score: number) => ({
    team_id: id,
    name: id,
    divisionname: 'Open',
    division_id: divisionId,
    logo_url: null,
    image_url: null,
    power_score: score,
  });

  const queueSeasons = () => {
    queueResult('seasons', { data: { id: 's2', start_date: '2025-01-01' }, error: null });
    queueResult('seasons', { data: { id: 's1' }, error: null });
  };

  it('rejects when the active season query has an error', async () => {
    queueResult('seasons', { data: null, error: pgError('active failed') });

    await expect(fetchPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch active season for power score trends: active failed'
    );
  });

  it('rejects when the previous season query has an error', async () => {
    queueResult('seasons', { data: { id: 's2', start_date: '2025-01-01' }, error: null });
    queueResult('seasons', { data: null, error: pgError('previous season failed') });

    await expect(fetchPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch previous season for power score trends: previous season failed'
    );
  });

  it('returns [] when the current scores come back empty', async () => {
    queueSeasons();
    queueResult('v_team_details', { data: null, error: null });

    await expect(fetchPowerScoreTrends()).resolves.toEqual([]);
  });

  it('returns [] when the previous scores come back empty', async () => {
    queueSeasons();
    queueResult('v_team_details', { data: [team('t1', 'd1', 80)], error: null });
    queueResult('team_season_stats', { data: null, error: null });

    await expect(fetchPowerScoreTrends()).resolves.toEqual([]);
  });

  it('rejects when the visible divisions query has an error', async () => {
    queueSeasons();
    queueResult('v_team_details', { data: [team('t1', 'd1', 80)], error: null });
    queueResult('team_season_stats', { data: [{ team_id: 't1', power_score: 0.7 }], error: null });
    queueResult('divisions', { data: null, error: pgError('divisions failed') });

    await expect(fetchPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch visible divisions for power score trends: divisions failed'
    );
  });

  it('lists fallers biggest drop first when direction is down', async () => {
    queueSeasons();
    queueResult('v_team_details', {
      data: [team('small', 'd1', 65), team('big', 'd1', 40), team('riser', 'd1', 90)],
      error: null,
    });
    queueResult('team_season_stats', {
      data: [
        { team_id: 'small', power_score: 0.7 },
        { team_id: 'big', power_score: 0.7 },
        { team_id: 'riser', power_score: 0.7 },
      ],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });

    const result = await fetchPowerScoreTrends('down');

    expect(result.map((t) => t.teamId)).toEqual(['big', 'small']);
  });
});

// ─── fetchWeeklyPowerScoreTrends ─────────────────────────────────────────────

describe('fetchWeeklyPowerScoreTrends', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetQueues();
    mockFrom.mockImplementation((table: string) => {
      const queue = queues.get(table);
      const next =
        queue && queue.length > 0
          ? (queue.shift() ?? { data: null, error: null })
          : { data: null, error: null };
      return makeChain(next);
    });
  });

  it('returns {trends:[], hasData:false, latestWeek:null} when no active season', async () => {
    queueResult('seasons', { data: null, error: null });

    const result = await fetchWeeklyPowerScoreTrends();

    expect(result).toEqual({ trends: [], hasData: false, latestWeek: null });
  });

  it('returns {trends:[], hasData:false, latestWeek:null} when weekNumbers is empty', async () => {
    queueResult('seasons', { data: { id: 's1' }, error: null });
    queueResult('power_score_snapshots', { data: [], error: null });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });

    const result = await fetchWeeklyPowerScoreTrends();

    expect(result).toEqual({ trends: [], hasData: false, latestWeek: null });
  });

  it('returns {trends:[], hasData:true, latestWeek:<week>} when only one unique week exists', async () => {
    queueResult('seasons', { data: { id: 's1' }, error: null });
    queueResult('power_score_snapshots', {
      data: [{ week_number: 5 }, { week_number: 5 }],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });

    const result = await fetchWeeklyPowerScoreTrends();

    expect(result).toEqual({ trends: [], hasData: true, latestWeek: 5 });
  });

  it('returns {trends:[], hasData:true, latestWeek:<currentWeek>} when a weekly snapshot query returns null data', async () => {
    queueResult('seasons', { data: { id: 's1' }, error: null });
    queueResult('power_score_snapshots', {
      data: [{ week_number: 2 }, { week_number: 1 }],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });
    // current week snapshots — null data triggers the early return
    queueResult('power_score_snapshots', { data: null, error: null });
    queueResult('power_score_snapshots', { data: [], error: null });

    const result = await fetchWeeklyPowerScoreTrends();

    expect(result).toEqual({ trends: [], hasData: true, latestWeek: 2 });
  });

  it('returns computed trend rows on full success', async () => {
    queueResult('seasons', { data: { id: 's1' }, error: null });
    queueResult('power_score_snapshots', {
      data: [{ week_number: 2 }, { week_number: 1 }],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });
    queueResult('power_score_snapshots', {
      data: [{ team_id: 't1', power_score: 90 }],
      error: null,
    });
    queueResult('power_score_snapshots', {
      data: [{ team_id: 't1', power_score: 70 }],
      error: null,
    });
    queueResult('v_team_details', {
      data: [
        {
          team_id: 't1',
          name: 'Alpha',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
        },
      ],
      error: null,
    });

    const result = await fetchWeeklyPowerScoreTrends();

    expect(result.hasData).toBe(true);
    expect(result.latestWeek).toBe(2);
    expect(result.trends).toHaveLength(1);
    expect(result.trends[0].teamId).toBe('t1');
    expect(result.trends[0].delta).toBe(20);
    expect(result.trends[0].currentWeek).toBe(2);
    expect(result.trends[0].previousWeek).toBe(1);
  });

  it('rejects when active season query has an error', async () => {
    queueResult('seasons', { data: null, error: pgError('seasons fetch failed') });

    await expect(fetchWeeklyPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch active season for weekly power score trends: seasons fetch failed'
    );
  });

  it('rejects when week numbers query has an error', async () => {
    queueResult('seasons', { data: { id: 's1' }, error: null });
    queueResult('power_score_snapshots', { data: null, error: pgError('weeks fetch failed') });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });

    await expect(fetchWeeklyPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch week numbers for weekly power score trends: weeks fetch failed'
    );
  });

  it('rejects when current weekly snapshots query has an error', async () => {
    queueResult('seasons', { data: { id: 's1' }, error: null });
    queueResult('power_score_snapshots', {
      data: [{ week_number: 2 }, { week_number: 1 }],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });
    queueResult('power_score_snapshots', {
      data: null,
      error: pgError('current snapshots failed'),
    });
    queueResult('power_score_snapshots', { data: [], error: null });

    await expect(fetchWeeklyPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch current weekly power score snapshots: current snapshots failed'
    );
  });

  const queueTwoWeeks = () => {
    queueResult('seasons', { data: { id: 's1' }, error: null });
    queueResult('power_score_snapshots', {
      data: [{ week_number: 2 }, { week_number: 1 }],
      error: null,
    });
  };

  it('rejects when the visible divisions query has an error', async () => {
    queueTwoWeeks();
    queueResult('divisions', { data: null, error: pgError('divisions failed') });

    await expect(fetchWeeklyPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch visible divisions for weekly power score trends: divisions failed'
    );
  });

  it('rejects when previous weekly snapshots query has an error', async () => {
    queueTwoWeeks();
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });
    queueResult('power_score_snapshots', { data: [], error: null });
    queueResult('power_score_snapshots', {
      data: null,
      error: pgError('previous snapshots failed'),
    });

    await expect(fetchWeeklyPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch previous weekly power score snapshots: previous snapshots failed'
    );
  });

  it('rejects when the team details query has an error', async () => {
    queueTwoWeeks();
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });
    queueResult('power_score_snapshots', {
      data: [{ team_id: 't1', power_score: 90 }],
      error: null,
    });
    queueResult('power_score_snapshots', {
      data: [{ team_id: 't1', power_score: 70 }],
      error: null,
    });
    queueResult('v_team_details', { data: null, error: pgError('details failed') });

    await expect(fetchWeeklyPowerScoreTrends()).rejects.toThrow(
      'Failed to fetch team details for weekly power score trends: details failed'
    );
  });

  it('returns every team, fallers too, for the caller to pick a direction', async () => {
    queueResult('seasons', { data: { id: 's1' }, error: null });
    queueResult('power_score_snapshots', {
      data: [{ week_number: 2 }, { week_number: 1 }],
      error: null,
    });
    queueResult('divisions', { data: [{ id: 'd1' }], error: null });
    queueResult('power_score_snapshots', {
      data: [
        { team_id: 't1', power_score: 60 },
        { team_id: 't2', power_score: 80 },
      ],
      error: null,
    });
    queueResult('power_score_snapshots', {
      data: [
        { team_id: 't1', power_score: 70 },
        { team_id: 't2', power_score: 75 },
      ],
      error: null,
    });
    queueResult('v_team_details', {
      data: [
        {
          team_id: 't1',
          name: 'Alpha',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
        },
        {
          team_id: 't2',
          name: 'Bravo',
          divisionname: 'Open',
          division_id: 'd1',
          logo_url: null,
          image_url: null,
        },
      ],
      error: null,
    });

    const result = await fetchWeeklyPowerScoreTrends();

    expect(result.hasData).toBe(true);
    expect(result.latestWeek).toBe(2);
    expect(result.trends.map((t) => [t.teamId, t.delta])).toEqual([
      ['t1', -10],
      ['t2', 5],
    ]);
    // The up/down pick filters out the other sign (the old 'up' read dropped t1).
    expect(pickWeeklyPowerScoreTrends(result, 'up').trends.map((t) => t.teamId)).toEqual(['t2']);
    expect(pickWeeklyPowerScoreTrends(result, 'down').trends.map((t) => t.teamId)).toEqual(['t1']);
  });
});

// ─── pickWeeklyPowerScoreTrends ──────────────────────────────────────────────

describe('pickWeeklyPowerScoreTrends', () => {
  const trend = (teamId: string, delta: number) => ({
    teamId,
    teamName: teamId,
    division: 'Open',
    currentScore: 50 + delta,
    previousScore: 50,
    delta,
    percentChange: (delta / 50) * 100,
    currentWeek: 4,
    previousWeek: 3,
  });
  // Read order. Elm and Fir tie on +6, Ash and Oak tie on -4; Yew did not move.
  const read = () => ({
    trends: [
      trend('ash', -4),
      trend('elm', 6),
      trend('yew', 0),
      trend('fir', 6),
      trend('oak', -4),
      trend('pine', 9),
      trend('birch', -7),
    ],
    hasData: true,
    latestWeek: 4,
  });
  const ids = (result: { trends: { teamId: string }[] }) => result.trends.map((t) => t.teamId);

  it('gives the risers, biggest first, ties in read order, at most the limit', () => {
    expect(ids(pickWeeklyPowerScoreTrends(read(), 'up', 10))).toEqual(['pine', 'elm', 'fir']);
    expect(ids(pickWeeklyPowerScoreTrends(read(), 'up', 2))).toEqual(['pine', 'elm']);
  });

  it('gives the fallers, biggest drop first, ties in read order', () => {
    expect(ids(pickWeeklyPowerScoreTrends(read(), 'down', 10))).toEqual(['birch', 'ash', 'oak']);
    expect(ids(pickWeeklyPowerScoreTrends(read(), 'down', 1))).toEqual(['birch']);
  });

  it('keeps the week and the data flag, and leaves the cached read alone', () => {
    const cached = read();
    const before = ids(cached);

    const picked = pickWeeklyPowerScoreTrends(cached, 'up', 3);

    expect(picked.latestWeek).toBe(4);
    expect(picked.hasData).toBe(true);
    expect(ids(cached)).toEqual(before);
  });

  it('keeps a no-data answer as it is', () => {
    const none = { trends: [], hasData: false, latestWeek: null };
    expect(pickWeeklyPowerScoreTrends(none, 'down', 1)).toEqual(none);
  });
});
