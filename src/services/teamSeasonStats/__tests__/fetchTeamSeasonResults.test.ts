import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DROPOUT_DIVISIONS } from '@/constants/dropoutDivisions';
import { DatabaseError, ValidationError } from '@/types/errors';

const mockFrom = vi.fn();
const calls: Array<[string, unknown[]]> = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

import { buildSeasonBreakdown } from '../assemblers';
import { fetchAllTeamSeasonResults, fetchTeamSeasonResults } from '../fetchTeamSeasonResults';
import type { SeasonStatRow } from '../types';

const TEAM_ID = '11111111-1111-4111-8111-111111111111';

const serve = (result: { data: unknown; error: unknown }) =>
  mockFrom.mockImplementation(() => ({
    select: (...selectArgs: unknown[]) => {
      calls.push(['select', selectArgs]);
      return {
        eq: (...eqArgs: unknown[]) => {
          calls.push(['eq', eqArgs]);
          return {
            order: (...orderArgs: unknown[]) => {
              calls.push(['order', orderArgs]);
              return Promise.resolve(result);
            },
          };
        },
      };
    },
  }));

/** A stored team_season_stats row with its season, as the read returns it. */
const row = (overrides: Partial<SeasonStatRow> = {}): SeasonStatRow => ({
  season_id: 's-fall',
  match_wins: 12,
  match_losses: 4,
  game_wins: 26,
  game_losses: 11,
  sos: 0.71,
  power_score: 0.7125,
  champion: true,
  runner_up: false,
  playoff_rank: 1,
  division_name: 'Competitive',
  seasons: { id: 's-fall', name: 'Fall 2026', start_date: '2026-09-01' },
  ...overrides,
});

// The first row of Doug's list: Bag Assassins, Fall 2025.
const [[dropoutKey, realDivision]] = Object.entries(DROPOUT_DIVISIONS);
const [dropoutTeam, dropoutSeason] = dropoutKey.split('_');

describe('a team stored as Hidden', () => {
  it.each([
    ['its real division when Doug’s list names it', dropoutTeam, dropoutSeason, realDivision],
    ['Unknown when nothing names it', TEAM_ID, 's-fall', 'Unknown'],
  ])('shows %s', async (_what, teamId, seasonId, expected) => {
    serve({ data: [row({ season_id: seasonId, division_name: 'Hidden' })], error: null });

    const [result] = await fetchTeamSeasonResults(teamId);

    expect(result.divisionName).toBe(expected);
  });

  // The season table: the map is the lookup and Doug's list together.
  it.each([
    ['its real division when the lookup has it', 'Recreational', 'Recreational'],
    ['Unknown when the lookup has Hidden too', 'Hidden', 'Unknown'],
  ])('shows %s in the season table', (_what, looked, expected) => {
    const empty = new Map<string, never>();
    const season = buildSeasonBreakdown(
      row({ division_name: 'Hidden' }),
      TEAM_ID,
      empty,
      empty,
      new Map([[`${TEAM_ID}_s-fall`, looked]]),
      { isTiedPlace: false, bracketHref: null }
    );

    expect(season.divisionName).toBe(expected);
  });
});

describe('fetchTeamSeasonResults', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it("reads only the team's own season rows, newest season first, in one read", async () => {
    serve({ data: [], error: null });

    await fetchTeamSeasonResults(TEAM_ID);

    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith('team_season_stats');
    expect(calls).toEqual([
      [
        'select',
        [
          'season_id, match_wins, match_losses, game_wins, game_losses, power_score, champion, runner_up, playoff_rank, division_name, seasons!inner(name, start_date, is_active, playoffs_active)',
        ],
      ],
      ['eq', ['team_id', TEAM_ID]],
      ['order', ['seasons(start_date)', { ascending: false }]],
    ]);
  });

  // The cards must not change: each figure is mapped as the season breakdown
  // (the cards' old source) maps it.
  it('maps each row exactly as the season breakdown does', async () => {
    // Newest first, as the read returns them, so the order is not under test here.
    const rows = [
      // A season just begun: no result, no score, no division, no finish.
      row({
        season_id: 's-winter',
        match_wins: 0,
        match_losses: 0,
        power_score: null,
        champion: null,
        runner_up: null,
        playoff_rank: null,
        division_name: null,
        seasons: { id: 's-winter', name: 'Winter 2027', start_date: '2027-01-05' },
      }),
      row(),
      row({
        season_id: 's-spring',
        champion: false,
        runner_up: true,
        playoff_rank: 2,
        seasons: { id: 's-spring', name: 'Spring 2026', start_date: '2026-03-01' },
      }),
      // No season embed on the row: the name reads "Unknown", as in the breakdown.
      row({ season_id: 's-orphan', seasons: null }),
    ];
    serve({ data: rows, error: null });

    const results = await fetchTeamSeasonResults(TEAM_ID);

    const empty = new Map();
    expect(results).toEqual(
      rows.map((stat) => {
        const full = buildSeasonBreakdown(stat, TEAM_ID, empty, empty, empty, {
          isTiedPlace: false,
          bracketHref: null,
        });
        return {
          seasonId: full.seasonId,
          seasonName: full.seasonName,
          divisionName: full.divisionName,
          matchWins: full.matchWins,
          matchLosses: full.matchLosses,
          gameWins: full.gameWins,
          gameLosses: full.gameLosses,
          powerScore: full.powerScore,
          playoffRank: full.playoffRank,
          isChampion: full.isChampion,
          isRunnerUp: full.isRunnerUp,
        };
      })
    );
    // Spot-check the 0-100 scale and the blanks.
    expect(results[1]).toMatchObject({ seasonName: 'Fall 2026', powerScore: 71.25 });
    expect(results[0]).toMatchObject({
      divisionName: 'Unknown',
      powerScore: null,
      isChampion: false,
      isRunnerUp: false,
    });
    expect(results[3].seasonName).toBe('Unknown');
  });

  // Two seasons that start the same day: the team page must pick the same
  // last season as the Teams page, whatever order the database returns.
  it('breaks a start-date tie by season id, as the Teams page does, and puts an unknown date last', async () => {
    serve({
      data: [
        row({ season_id: 's-b', seasons: { id: 's-b', name: 'Fall B', start_date: '2026-09-01' } }),
        row({ season_id: 's-none', seasons: null }),
        row({ season_id: 's-a', seasons: { id: 's-a', name: 'Fall A', start_date: '2026-09-01' } }),
        row({
          season_id: 's-new',
          seasons: { id: 's-new', name: 'Winter', start_date: '2027-01-05' },
        }),
      ],
      error: null,
    });

    const results = await fetchTeamSeasonResults(TEAM_ID);

    expect(results.map((result) => result.seasonId)).toEqual(['s-new', 's-a', 's-b', 's-none']);
    // The date is only used to sort: the cards' shape is unchanged.
    expect(results[0]).not.toHaveProperty('seasonStartDate');
  });

  it('returns an empty list for a team with no season row', async () => {
    serve({ data: [], error: null });
    await expect(fetchTeamSeasonResults(TEAM_ID)).resolves.toEqual([]);

    serve({ data: null, error: null });
    await expect(fetchTeamSeasonResults(TEAM_ID)).resolves.toEqual([]);
  });

  it('throws a DatabaseError when the read fails (the cards keep the plain figures)', async () => {
    serve({ data: null, error: { message: 'boom', code: '500', details: null, hint: null } });

    await expect(fetchTeamSeasonResults(TEAM_ID)).rejects.toThrow(DatabaseError);
  });

  it('rejects an invalid team id before querying', async () => {
    mockFrom.mockClear();

    await expect(fetchTeamSeasonResults('team-1')).rejects.toThrow(ValidationError);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});

describe('fetchAllTeamSeasonResults', () => {
  const ranges: Array<[number, number]> = [];

  /** Serves the paged read: each .range() call takes the next page. */
  const servePages = (pages: Array<{ data: unknown; error: unknown }>) => {
    let page = 0;
    mockFrom.mockImplementation(() => ({
      select: (...selectArgs: unknown[]) => {
        calls.push(['select', selectArgs]);
        const chain = {
          order: (...orderArgs: unknown[]) => {
            calls.push(['order', orderArgs]);
            return chain;
          },
          range: (from: number, to: number) => {
            ranges.push([from, to]);
            return Promise.resolve(pages[page++] ?? { data: [], error: null });
          },
        };
        return chain;
      },
    }));
  };

  /** One stored row per team and season: `teams` teams x `seasons` seasons. */
  const league = (teams: number, seasons: number) =>
    Array.from({ length: teams * seasons }, (_, i) => ({
      team_id: `team-${Math.floor(i / seasons)}`,
      ...row({
        season_id: `s-${i % seasons}`,
        seasons: {
          id: `s-${i % seasons}`,
          name: `Season ${i % seasons}`,
          start_date: '2026-01-01',
        },
      }),
    }));

  beforeEach(() => {
    calls.length = 0;
    ranges.length = 0;
  });

  it.each([10, 50, 100])(
    'reads %i teams x 6 seasons in one request, whatever the number of teams',
    async (teams) => {
      servePages([{ data: league(teams, 6), error: null }]);

      const results = await fetchAllTeamSeasonResults();

      expect(results).toHaveLength(teams * 6);
      expect(mockFrom).toHaveBeenCalledTimes(1);
      expect(mockFrom).toHaveBeenCalledWith('team_season_stats');
      expect(ranges).toEqual([[0, 999]]);
    }
  );

  it('reads every team, in a unique order, with the same columns as the team read', async () => {
    servePages([{ data: [], error: null }]);

    await fetchAllTeamSeasonResults();

    expect(calls).toEqual([
      [
        'select',
        [
          'team_id, season_id, match_wins, match_losses, game_wins, game_losses, power_score, champion, runner_up, playoff_rank, division_name, seasons!inner(name, start_date, is_active, playoffs_active)',
        ],
      ],
      ['order', ['season_id', { ascending: true }]],
      ['order', ['team_id', { ascending: true }]],
    ]);
  });

  it('pages past the 1,000-row cap: 1,001 rows take two requests', async () => {
    const rows = league(1001, 1);
    servePages([
      { data: rows.slice(0, 1000), error: null },
      { data: rows.slice(1000), error: null },
    ]);

    const results = await fetchAllTeamSeasonResults();

    expect(results).toHaveLength(1001);
    expect(mockFrom).toHaveBeenCalledTimes(2);
    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it('throws when a later page fails (a partial list would pick an older season)', async () => {
    servePages([
      { data: league(1000, 1), error: null },
      { data: null, error: { message: 'boom', code: '500', details: null, hint: null } },
    ]);

    await expect(fetchAllTeamSeasonResults()).rejects.toThrow(DatabaseError);
  });

  it("maps each row as the team read does, plus the team and the season's start date", async () => {
    const stored = row({ champion: false, runner_up: true, playoff_rank: 2 });
    serve({ data: [stored], error: null });
    const [teamRead] = await fetchTeamSeasonResults(TEAM_ID);

    servePages([{ data: [{ team_id: TEAM_ID, ...stored }], error: null }]);
    const [leagueRead] = await fetchAllTeamSeasonResults();

    expect(leagueRead).toEqual({
      ...teamRead,
      teamId: TEAM_ID,
      seasonStartDate: '2026-09-01',
      isOver: true,
    });
    expect(leagueRead).toMatchObject({ gameWins: 26, gameLosses: 11, powerScore: 71.25 });
  });
});
