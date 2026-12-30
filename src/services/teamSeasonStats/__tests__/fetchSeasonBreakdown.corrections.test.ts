import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockFrom = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));
vi.mock('@/services/divisions/RealDivisionService', () => ({
  fetchRealDivisionOverrides: vi.fn(() => Promise.resolve(new Map())),
}));

import { fetchSeasonBreakdown } from '../fetchSeasonBreakdown';

/** A season row is written when the season closes. The results can be corrected after that. */

const US = '11111111-1111-4111-8111-111111111111';
const THEM = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const seasonRow = (id: string, startDate: string, powerScore: number, isOpen = false) => ({
  season_id: id,
  match_wins: 3,
  match_losses: 1,
  game_wins: 6,
  game_losses: 2,
  sos: 0.7,
  power_score: powerScore,
  champion: false,
  runner_up: false,
  playoff_rank: null,
  division_name: 'Competitive',
  seasons: {
    id,
    name: id,
    start_date: startDate,
    is_archived: !isOpen,
    is_active: isOpen,
    playoffs_active: false,
  },
});

const match = (id: string, seasonId: string, isWin: boolean) => ({
  id,
  winner_id: isWin ? US : THEM,
  loser_id: isWin ? THEM : US,
  team1_game_wins: isWin ? 2 : 0,
  team2_game_wins: isWin ? 0 : 2,
  team1_id: US,
  team2_id: THEM,
  season_id: seasonId,
});
/** As many matches of a season as the word has letters: "WWL". */
const season = (id: string, results: string) =>
  [...results].map((letter, index) => match(`${id}-${index}`, id, letter === 'W'));

const read = (stats: unknown[], archived: unknown[], current: unknown[] = []) => {
  const answer = (data: unknown) => Promise.resolve({ data, error: null });
  mockFrom.mockImplementation((table: string) => {
    if (table === 'team_season_stats') {
      return {
        select: (columns: string) =>
          columns.includes('seasons!inner')
            ? { eq: () => ({ order: () => answer(stats) }) }
            : { order: () => ({ order: () => ({ range: () => answer([]) }) }) },
      };
    }
    const rows = { matches: current, matches_archive: archived }[table] ?? [];
    return { select: () => ({ or: () => ({ eq: () => answer(rows), not: () => answer(rows) }) }) };
  });
  return fetchSeasonBreakdown(US);
};

const FALL = seasonRow('fall', '2026-10-01', 0.9);
const SUMMER = seasonRow('summer', '2026-06-01', 0.6);

describe('fetchSeasonBreakdown after a correction', () => {
  beforeEach(() => {
    mockFrom.mockReset();
  });

  it('keeps every stored figure while the results agree', async () => {
    const stats = await read(
      [FALL, SUMMER],
      [...season('fall', 'WWWL'), ...season('summer', 'WWWL')]
    );
    expect(stats?.seasons).toMatchObject([
      { matchWins: 3, matchLosses: 1, powerScore: 90, correction: null },
      { matchWins: 3, matchLosses: 1, powerScore: 60, correction: null },
    ]);
    expect(stats?.bestSeason?.seasonId).toBe('fall');
    expect(stats?.averagePowerScore).toBe(75);
  });

  it('counts the record, the games and the percentages again, and drops the old Power Score', async () => {
    const stats = await read(
      [FALL, SUMMER],
      [...season('fall', 'WWLL'), ...season('summer', 'WWWL')]
    );
    expect(stats?.seasons[0]).toMatchObject({
      matchWins: 2,
      matchLosses: 2,
      winPct: 50,
      gameWins: 4,
      gameLosses: 4,
      gameWinPct: 50,
      powerScore: null,
      correction: { hasRecord: true, hasGames: true },
    });
    expect(stats?.averagePowerScore).toBe(60);
  });

  it('names no best season while the one in review can still be it', async () => {
    const fallCorrected = [...season('fall', 'WWLL'), ...season('summer', 'WWWL')];
    expect((await read([FALL, SUMMER], fallCorrected))?.bestSeason).toBeNull();

    // One win fewer cannot bring a low score to the top.
    const low = { ...FALL, power_score: 0.1 };
    expect((await read([low, SUMMER], fallCorrected))?.bestSeason?.seasonId).toBe('summer');
  });

  it('gives no record when the results deny the stored one and hold no better one', async () => {
    const stats = await read([FALL], season('fall', 'WWLLL'));
    expect(stats?.seasons[0]).toMatchObject({
      powerScore: null,
      correction: { hasRecord: false, hasGames: false },
    });
  });

  it('gives no average at all when the only Power Score is an old one', async () => {
    const stats = await read([FALL], season('fall', 'WWLL'));
    expect(stats?.averagePowerScore).toBeNull();
  });

  it('counts a match that is in both tables once, as its current row says', async () => {
    const archived = season('fall', 'WWWL');
    const same = await read([FALL], archived, [match('fall-0', 'fall', true)]);
    expect(same?.seasons[0]).toMatchObject({ matchWins: 3, correction: null, sweeps: 3 });

    const corrected = await read([FALL], archived, [match('fall-0', 'fall', false)]);
    expect(corrected?.seasons[0]).toMatchObject({ matchWins: 2, matchLosses: 2, sweeps: 2 });
  });

  it('leaves a season alone when a result is missing or the season still runs', async () => {
    expect((await read([FALL], season('fall', 'WWW')))?.seasons[0].correction).toBeNull();
    const open = seasonRow('fall', '2026-10-01', 0.9, true);
    expect((await read([open], season('fall', 'WWLL')))?.seasons[0]).toMatchObject({
      matchWins: 3,
      powerScore: 90,
      correction: null,
    });
  });
});
