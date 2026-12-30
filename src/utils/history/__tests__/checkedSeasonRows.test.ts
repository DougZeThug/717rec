import { describe, expect, it } from 'vitest';

import { checkSeasonRows, pickSeasonLeaders } from '../checkedSeasonRows';
import type { RecordBookSource } from '../recordBook';

/*
 * Three teams, each pair met once: A beat B, A beat C, B beat C.
 * Stored: A 2–0, B 1–1, C 0–2.
 */
const row = (id: string, wins: number, losses: number, power: number | null) => ({
  team_id: id,
  season_id: 's1',
  match_wins: wins,
  match_losses: losses,
  game_wins: wins * 2,
  game_losses: losses * 2,
  power_score: power,
  champion: false,
});
type Row = ReturnType<typeof row> & { denied_place_record?: unknown };
const ROWS: Row[] = [row('a', 2, 0, 0.8), row('b', 1, 1, 0.5), row('c', 0, 2, 0.1)];

const match = (one: string, two: string, winnerId: string | null, seasonId = 's1') => ({
  id: `${seasonId} ${one}${two}`,
  seasonId,
  date: '2026-09-10T23:00:00Z',
  team1Id: one,
  team2Id: two,
  winnerId,
  isLevel: winnerId === null,
});
const PLAYED = [match('a', 'b', 'a'), match('a', 'c', 'a'), match('b', 'c', 'b')];

const book = (
  regularMatches: RecordBookSource['regularMatches'],
  rows: Row[] = ROWS
): RecordBookSource => ({
  seasons: [
    {
      id: 's1',
      name: 'Fall 2026',
      startDate: '2026-09-03',
      endDate: null,
      isActive: false,
      playoffsActive: false,
    },
  ],
  teams: [],
  brackets: [],
  playoffMatches: [],
  regularMatches,
  seasonStats: rows.map((stored) => ({
    teamId: stored.team_id,
    seasonId: stored.season_id,
    champion: stored.champion,
    divisionName: 'Competitive',
    powerScore: stored.power_score,
    matchWins: stored.match_wins,
    matchLosses: stored.match_losses,
    gameWins: stored.game_wins,
    gameLosses: stored.game_losses,
  })),
});
const turned = [match('a', 'b', 'b'), ...PLAYED.slice(1)];
const names = (rows: Parameters<typeof pickSeasonLeaders<Row>>[0]) => {
  const { mostWins, highestScore, mostGameWins, leader } = pickSeasonLeaders(rows);
  return [mostWins, highestScore, mostGameWins, leader].map((team) => team?.team_id ?? null);
};

describe('checkSeasonRows', () => {
  it('leaves rows alone that their results hold', () => {
    const checked = checkSeasonRows(ROWS, book(PLAYED));
    expect(checked).toEqual(ROWS);
    expect(names(checked)).toEqual(['a', 'a', 'a', 'a']);
  });

  it('counts the record again after a result was turned round', () => {
    const [a, b, c] = checkSeasonRows(ROWS, book(turned));
    expect([a.match_wins, a.match_losses]).toEqual([1, 1]);
    expect([b.match_wins, b.match_losses]).toEqual([2, 0]);
    expect(a.old_figures?.isCounted).toBe(true);
    expect(c.old_figures).toBeUndefined();
    // B leads the wins. Who leads the other two, the stored figures cannot say.
    expect(names([a, b, c])).toEqual(['b', null, null, null]);
    expect(ROWS[0].match_wins).toBe(2);
  });

  it('keeps the stored record and names nobody when a win became a tie', () => {
    const [a, b, c] = checkSeasonRows(ROWS, book([match('a', 'b', null), ...PLAYED.slice(1)]));
    expect(a.match_wins).toBe(2);
    expect(a.old_figures).toMatchObject({ isCounted: false, mostWins: 2 });
    expect(names([a, b, c])[0]).toBeNull();
  });

  it('keeps a leader that no corrected team can reach', () => {
    const rows = [row('z', 20, 0, 0.99), ...ROWS];
    const others = Array.from({ length: 20 }, (_, index) => ({
      ...match('z', 'x', 'z'),
      id: `z${index}`,
    }));
    const checked = checkSeasonRows(rows, book([...turned, ...others], rows));
    expect(names(checked).slice(0, 1)).toEqual(['z']);
    expect(names(checked)[2]).toBe('z');
  });

  it('counts only the matches of its own season', () => {
    expect(checkSeasonRows(ROWS, book([...PLAYED, match('a', 'b', 'b', 's0')]))).toEqual(ROWS);
  });

  it('denies nothing with results of another moment', () => {
    // The league corrected the rows, and the results were read before that.
    const fixed = [row('a', 1, 1, 0.5), row('b', 2, 0, 0.8), row('c', 0, 2, 0.1)];
    expect(checkSeasonRows(fixed, book(PLAYED))).toEqual(fixed);
    // A team that only one of the two reads has.
    expect(checkSeasonRows([...ROWS, row('d', 5, 0, 1)], book(turned))).toHaveLength(4);
    expect(checkSeasonRows([...ROWS, row('d', 5, 0, 1)], book(turned))[0]).toBe(ROWS[0]);
  });

  it('believes a newer read that denies a title', () => {
    const rows: Row[] = [
      { ...ROWS[0], champion: true, denied_place_record: { wins: 1, losses: 1 } },
      ROWS[1],
      ROWS[2],
    ];
    const checked = checkSeasonRows(rows, book(PLAYED, rows));
    expect(checked[0].old_figures?.isCounted).toBe(false);
    expect(names(checked)[1]).toBeNull();
  });

  describe('with the games of each match', () => {
    const games = (one: number, two: number) => ({ games: [one, two] as const });
    const FULL = PLAYED.map((played) => ({ ...played, ...games(2, 0) }));

    it('counts the games again too, and only the Power Score stays old', () => {
      const checked = checkSeasonRows(
        ROWS,
        book([{ ...FULL[0], winnerId: 'b', ...games(1, 2) }, ...FULL.slice(1)])
      );
      const [a, b] = checked;
      expect([a.game_wins, a.game_losses]).toEqual([3, 2]);
      expect([b.game_wins, b.game_losses]).toEqual([4, 1]);
      expect(a.old_figures).toMatchObject({ isCounted: true, areGamesCounted: true });
      expect(names(checked)).toEqual(['b', null, 'b', null]);
    });

    it('sees a score that changed under the same winner', () => {
      // Stored: A swept B. The league corrected it to 2–1.
      const checked = checkSeasonRows(
        ROWS,
        book([{ ...FULL[0], ...games(2, 1) }, ...FULL.slice(1)])
      );
      const [a, b, c] = checked;
      expect([a.match_wins, a.game_wins, a.game_losses]).toEqual([2, 4, 1]);
      expect([b.match_wins, b.game_wins, b.game_losses]).toEqual([1, 3, 2]);
      expect(b.old_figures?.highestScore).toBeGreaterThan(0.5);
      expect(c.old_figures).toBeUndefined();
    });

    it('proves nothing with a match whose games are not stored', () => {
      const [first, ...others] = FULL;
      expect(checkSeasonRows(ROWS, book([{ ...first, games: null }, ...others]))).toEqual(ROWS);
    });
  });

  it('counts both teams of a corrected final again, and leaves the teams they met alone', () => {
    // Stored: B won the first final and A the second. The second was turned round after the
    // season closed, so the season's own read holds back both places.
    const rows: Row[] = [
      { ...row('a', 2, 1, 0.8), champion: true, denied_place_record: { wins: 1, losses: 2 } },
      { ...row('b', 2, 1, 0.7), denied_place_record: { wins: 3, losses: 0 } },
      row('c', 0, 2, 0.1),
    ];
    const playoff = (played: (typeof PLAYED)[number], round: number, matchType: string) => ({
      ...played,
      id: `${matchType} ${round} ${played.id}`,
      bracketId: 'k',
      round,
      position: 1,
      matchType,
    });
    const checked = checkSeasonRows(rows, {
      ...book([], rows),
      brackets: [{ id: 'k', seasonId: 's1', format: 'Double Elimination' }],
      playoffMatches: [
        playoff(PLAYED[1], 1, 'winners'),
        playoff(PLAYED[2], 1, 'losers'),
        playoff(turned[0], 1, 'finals'),
        playoff(turned[0], 2, 'finals'),
      ],
    });
    expect(checked.map((team) => [team.match_wins, team.match_losses])).toEqual([
      [1, 2],
      [3, 0],
      [0, 2],
    ]);
    expect(checked[2].old_figures).toBeUndefined();
    expect(names(checked)[0]).toBe('b');
  });
});
