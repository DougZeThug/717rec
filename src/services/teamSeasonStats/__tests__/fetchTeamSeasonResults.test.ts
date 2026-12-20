import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError, ValidationError } from '@/types/errors';

const mockFrom = vi.fn();
const calls: Array<[string, unknown[]]> = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

import { buildSeasonBreakdown } from '../assemblers';
import { fetchTeamSeasonResults } from '../fetchTeamSeasonResults';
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
          'season_id, match_wins, match_losses, power_score, champion, runner_up, playoff_rank, division_name, seasons!inner(name, start_date)',
        ],
      ],
      ['eq', ['team_id', TEAM_ID]],
      ['order', ['seasons(start_date)', { ascending: false }]],
    ]);
  });

  // The cards must not change: each figure is mapped as the season breakdown
  // (the cards' old source) maps it.
  it('maps each row exactly as the season breakdown does', async () => {
    const rows = [
      row(),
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
      row({ season_id: 's-spring', champion: false, runner_up: true, playoff_rank: 2 }),
      // No season embed on the row: the name reads "Unknown", as in the breakdown.
      row({ season_id: 's-orphan', seasons: null }),
    ];
    serve({ data: rows, error: null });

    const results = await fetchTeamSeasonResults(TEAM_ID);

    const empty = new Map();
    expect(results).toEqual(
      rows.map((stat) => {
        const full = buildSeasonBreakdown(stat, TEAM_ID, empty, empty, empty);
        return {
          seasonId: full.seasonId,
          seasonName: full.seasonName,
          divisionName: full.divisionName,
          matchWins: full.matchWins,
          matchLosses: full.matchLosses,
          powerScore: full.powerScore,
          playoffRank: full.playoffRank,
          isChampion: full.isChampion,
          isRunnerUp: full.isRunnerUp,
        };
      })
    );
    // Spot-check the 0-100 scale and the blanks.
    expect(results[0]).toMatchObject({ seasonName: 'Fall 2026', powerScore: 71.25 });
    expect(results[1]).toMatchObject({
      divisionName: 'Unknown',
      powerScore: null,
      isChampion: false,
      isRunnerUp: false,
    });
    expect(results[3].seasonName).toBe('Unknown');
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
