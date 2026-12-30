import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));
vi.mock('@/utils/logger', () => ({ errorLog: vi.fn(), warnLog: vi.fn(), dbLog: vi.fn() }));

const fetchSources = vi.hoisted(() => vi.fn());
vi.mock('@/services/seasonCard/fetchChampionCardSources', () => ({
  fetchChampionCardSources: (...args: unknown[]) => fetchSources(...args) as unknown,
}));

import type { CardMatch, SeasonCardSource } from '@/types/seasonCard';

import { SeasonStatsService } from '../SeasonStatsService';

const dbError = { message: 'nope', code: '42P01', details: null, hint: null };

/** A query that answers with `result` after any chain of filters. */
const query = (result: { data: unknown; error: unknown }) => {
  const chain: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const method of ['select', 'eq', 'not', 'order']) chain[method] = () => chain;
  return chain;
};

const row = (team_id: string, playoff_rank: number | null, is_archived = true) => ({
  team_id,
  season_id: 's1',
  match_wins: 1,
  match_losses: 1,
  game_wins: 2,
  game_losses: 2,
  sos: null,
  power_score: null,
  champion: false,
  runner_up: false,
  division_name: 'Competitive',
  playoff_rank,
  teams: { name: `Team ${team_id}`, logo_url: null, image_url: null },
  seasons: { is_archived },
});

const match = (winner_id: string, loser_id: string | null) => ({
  bracket_id: 'b1',
  winner_id,
  loser_id,
  team1_id: winner_id,
  team2_id: loser_id,
});

const setup = (rows: unknown[], matches: { data: unknown; error: unknown }) =>
  mockFrom.mockImplementation((table: string) =>
    query(table === 'team_season_stats' ? { data: rows, error: null } : matches)
  );

describe('SeasonStatsService.fetchSeasonStatsForAccordion', () => {
  beforeEach(() => vi.clearAllMocks());

  it('gives the playoff record to a team that played but has no place, and only to that team', async () => {
    setup([row('a', 1), row('b', null), row('c', null)], {
      data: [match('a', 'b'), match('b', 'x'), match('c', null)],
      error: null,
    });

    const result = await SeasonStatsService.fetchSeasonStatsForAccordion('s1');

    expect(result.map((r) => [r.team_id, r.unplaced_playoff_record])).toEqual([
      ['a', null],
      ['b', { wins: 1, losses: 1 }],
      // Only a bye: it never played.
      ['c', null],
    ]);
  });

  it.each([
    { label: 'every team has a place', rows: [row('a', 1), row('b', 2)] },
    { label: 'the season is not closed', rows: [row('a', null, false)] },
  ])('does not read the matches when $label', async ({ rows }) => {
    setup(rows, { data: [match('a', 'b')], error: null });
    const result = await SeasonStatsService.fetchSeasonStatsForAccordion('s1');
    expect(result.every((r) => r.unplaced_playoff_record === null)).toBe(true);
    expect(mockFrom).toHaveBeenCalledTimes(1);
  });

  describe('a stored title and the finals', () => {
    const champion = { ...row('a', 1), champion: true, match_wins: 5, match_losses: 1 };
    const second = { ...row('b', 2), runner_up: true, match_wins: 4, match_losses: 2 };
    const final = (winner: string, loser: string, format = 'Double Elimination') => ({
      ...match(winner, loser),
      match_type: 'finals',
      brackets: { season_id: 's1', format },
    });
    /** The team's own results: lost once, came back, won the first final, then this one. */
    const results = (deciding: 'W' | 'L'): SeasonCardSource => {
      const season = {
        id: 's1',
        name: 'Fall 2026',
        startDate: '2026-09-03',
        isOver: true,
        divisionName: 'Competitive',
        matchWins: 5,
        matchLosses: 1,
        playoffRank: 1,
        isChampion: true,
        isRunnerUp: false,
      };
      const road: [string, number, CardMatch['result']][] = [
        ['winners', 1, 'W'],
        ['winners', 2, 'L'],
        ['losers', 2, 'W'],
        ['losers', 3, 'W'],
        ['finals', 1, 'W'],
        ['finals', 2, deciding],
      ];
      return {
        seasons: [season],
        season,
        matches: road.map(([group, round, result]) => ({
          id: `${group}${round}`,
          seasonId: 's1',
          opponentId: 'b',
          result,
          games: null,
          date: null,
          playoff: { group, round, position: 1, isFinal: group === 'finals', bracketId: 'b1' },
        })),
        brackets: {},
        champions: {},
        droppedOut: [],
        editions: [],
      };
    };
    const load = async (finals: unknown[], rows: unknown[] = [champion, second]) => {
      setup(rows, { data: finals, error: null });
      return SeasonStatsService.fetchSeasonStatsForAccordion('s1');
    };

    it('reads nothing more while the last final agrees', async () => {
      const [first] = await load([final('b', 'a'), final('a', 'b')]);
      expect(first).toMatchObject({ champion: true, denied_place_record: null });
      expect(fetchSources).not.toHaveBeenCalled();
      expect(mockFrom).toHaveBeenCalledTimes(2);
    });

    it('marks the title that the results deny, and leaves the stored row for the editor', async () => {
      fetchSources.mockResolvedValue({ a: results('L') });
      const [first, runnerUp] = await load(
        [final('a', 'b'), final('b', 'a')],
        [champion, row('b', 2)]
      );
      expect(fetchSources).toHaveBeenCalledWith('s1', ['a']);
      expect(first).toMatchObject({
        champion: true,
        playoff_rank: 1,
        denied_place_record: { wins: 4, losses: 2 },
      });
      // Nobody else is named champion.
      expect(runnerUp).toMatchObject({ champion: false, denied_place_record: null });
    });

    it('believes the title when the team’s own results still hold it', async () => {
      fetchSources.mockResolvedValue({ a: results('W') });
      const [first] = await load([final('b', 'a')], [champion]);
      expect(first.denied_place_record).toBeNull();
    });

    it.each([
      ['a third-place match', [final('b', 'a', 'Single Elimination')], champion],
      [
        'open playoffs',
        [final('b', 'a')],
        { ...champion, seasons: { is_archived: true, is_active: false, playoffs_active: true } },
      ],
    ])('doubts nothing from %s', async (_name, finals, stored) => {
      const [first] = await load(finals, [stored]);
      expect(first.denied_place_record).toBeNull();
      expect(fetchSources).not.toHaveBeenCalled();
    });
  });

  it('throws when the matches cannot be read', async () => {
    setup([row('a', null)], { data: null, error: dbError });
    await expect(SeasonStatsService.fetchSeasonStatsForAccordion('s1')).rejects.toThrow(
      DatabaseError
    );
  });
});
