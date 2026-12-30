import { describe, expect, it } from 'vitest';

import { type PlayoffRow, type RegularRow, toCardMatches } from '@/services/seasonCard/cardRows';
import type { CardSeason, SeasonCardSource } from '@/types/seasonCard';
import type { RecordBookSource } from '@/utils/history/recordBook';
import { checkTotals } from '@/utils/history/verifiedTotals';
import { correctedSeason } from '@/utils/seasonCard/trustBracket';

/**
 * History and Insights check a season record with the results of the whole league,
 * the team page and the season card with the team's own. From the same rows both must
 * take the same decision, whatever was corrected, lost or stored twice.
 */

const US = 'us';
const SEASON = 'fall';

type Games = [number | null, number | null];
interface Row {
  id: string;
  isPlayoff: boolean;
  opponent: string | null;
  winner: string | null;
  games: Games;
}

const won = (id: string, games: Games = [2, 0], isPlayoff = false): Row => ({
  id,
  isPlayoff,
  opponent: 'them',
  winner: US,
  games,
});
const lost = (id: string, games: Games = [0, 2], isPlayoff = false): Row => ({
  ...won(id, games, isPlayoff),
  winner: 'them',
});

const BRACKET = { season_id: SEASON, format: 'Double Elimination', uses_brackets_manager: true };

const asBook = (rows: Row[], stored: CardSeason): RecordBookSource => {
  const sides = (row: Row) => ({
    id: row.id,
    team1Id: US,
    team2Id: row.opponent,
    winnerId: row.winner,
    games:
      row.games[0] === null || row.games[1] === null ? null : ([...row.games] as [number, number]),
  });
  return {
    seasons: [],
    teams: [],
    brackets: [{ id: 'b', seasonId: SEASON, format: BRACKET.format }],
    seasonStats: [
      {
        teamId: US,
        seasonId: SEASON,
        champion: false,
        powerScore: 0.8,
        divisionName: null,
        matchWins: stored.matchWins,
        matchLosses: stored.matchLosses,
        gameWins: stored.gameWins ?? 0,
        gameLosses: stored.gameLosses ?? 0,
      },
    ],
    regularMatches: rows
      .filter((row) => !row.isPlayoff)
      .map((row) => ({
        ...sides(row),
        seasonId: SEASON,
        date: null,
        isLevel: Boolean(row.games[0]) && row.games[0] === row.games[1],
      })),
    playoffMatches: rows
      .filter((row) => row.isPlayoff && row.winner)
      .map((row) => ({
        ...sides(row),
        bracketId: 'b',
        round: 1,
        position: 1,
        matchType: 'winners',
      })),
  };
};

const asCard = (rows: Row[], stored: CardSeason): SeasonCardSource => {
  const sides = (row: Row) => ({
    id: row.id,
    team1_id: US,
    team2_id: row.opponent,
    winner_id: row.winner,
  });
  const regular = rows
    .filter((row) => !row.isPlayoff)
    .map((row): RegularRow => ({
      ...sides(row),
      season_id: SEASON,
      date: null,
      team1_game_wins: row.games[0],
      team2_game_wins: row.games[1],
    }));
  const playoffs = rows
    .filter((row) => row.isPlayoff)
    .map((row): PlayoffRow => ({
      ...sides(row),
      bracket_id: 'b',
      round: 1,
      position: 1,
      match_type: 'winners',
      team1_score: row.games[0],
      team2_score: row.games[1],
      brackets: BRACKET,
    }));
  return {
    seasons: [stored],
    season: stored,
    matches: toCardMatches(US, { regular, playoffs }),
    brackets: {},
    champions: {},
    droppedOut: [],
    editions: [],
  };
};

/** 4–0 and 4–1: the record as it was stored when the season closed. */
const PLAYED: Row[] = [
  won('r1'),
  won('r2', [2, 1]),
  won('r3'),
  won('r4'),
  won('p1', [2, 0], true),
  lost('p2', [1, 2], true),
  won('p3', [2, 0], true),
  won('p4', [2, 1], true),
  won('p5', [2, 0], true),
];
const STORED: CardSeason = {
  id: SEASON,
  name: 'Fall 2026',
  startDate: '2026-10-01',
  isOver: true,
  divisionName: null,
  matchWins: 8,
  matchLosses: 1,
  gameWins: 17,
  gameLosses: 4,
  playoffRank: null,
  isChampion: false,
  isRunnerUp: false,
};

/** Both decisions: null when the stored record stands. */
const decide = (rows: Row[]) => {
  const book = asBook(rows, STORED);
  const { isStale, record } = checkTotals(book)(book.seasonStats[0]);
  const card = correctedSeason(asCard(rows, STORED), SEASON);
  return { league: isStale ? { record } : null, team: card && { record: card.record } };
};
const swap = (id: string, next: Row) => PLAYED.map((row) => (row.id === id ? next : row));

describe('one decision about a corrected season record', () => {
  it.each<[string, Row[], { record: { wins: number; losses: number } | null } | null]>([
    ['nothing changed', PLAYED, null],
    ['a win turned round', swap('r1', lost('r1')), { record: { wins: 7, losses: 2 } }],
    [
      'a win turned round beside its old score',
      swap('r1', { ...won('r1'), winner: 'them' }),
      { record: { wins: 7, losses: 2 } },
    ],
    [
      'the final turned round',
      swap('p5', lost('p5', [0, 2], true)),
      { record: { wins: 7, losses: 2 } },
    ],
    ['only the games: 2–1 to 2–0', swap('r2', won('r2')), { record: { wins: 8, losses: 1 } }],
    [
      'two results that cancel out, with other games',
      swap('r1', lost('r1')).map((row) => (row.id === 'p2' ? won('p2', [2, 0], true) : row)),
      { record: { wins: 8, losses: 1 } },
    ],
    [
      'a win turned into a tie',
      swap('r1', { ...won('r1', [1, 1]), winner: null }),
      { record: null },
    ],
    ['a result with no score', swap('r1', won('r1', [null, null])), null],
    ['a missing result', PLAYED.slice(1), null],
    ['a short archive', PLAYED.slice(6), null],
    ['no results at all', [], null],
    ['more results than the record counts', [...PLAYED, won('r9')], { record: null }],
    ['a match in both tables for a moment', [...PLAYED, PLAYED[0]], null],
    ['a bye', [...PLAYED, { ...won('bye', [null, null], true), opponent: null }], null],
    [
      'a missing result and one more loss',
      swap('r1', lost('r1')).filter(({ id }) => id !== 'r2'),
      { record: null },
    ],
  ])('%s', (_what, rows, expected) => {
    expect(decide(rows)).toEqual({ league: expected, team: expected });
  });

  it('is the same for any mix of corrections', () => {
    // A fixed row of numbers: a failure comes back on the next run.
    let seed = 7;
    const pick = (count: number) => {
      seed = (seed * 16807) % 2147483647;
      return seed % count;
    };
    for (let run = 0; run < 500; run += 1) {
      const rows = PLAYED.flatMap((row): Row[] => {
        const { id, isPlayoff } = row;
        const outcomes: Row[][] = [
          [row],
          [row],
          [row],
          [lost(id, [pick(2), 2], isPlayoff)],
          [won(id, [2, pick(2)], isPlayoff)],
          [{ ...row, winner: 'them' }],
          isPlayoff ? [row] : [{ ...row, winner: null, games: [1, 1] }],
          [{ ...row, games: [null, null] }],
          [{ ...row, games: [0, 0] }],
          isPlayoff ? [row] : [{ ...row, winner: null, games: [0, 0] }],
          [],
          [row, { ...row, id: `${id}-copy` }],
        ];
        return outcomes[pick(outcomes.length)];
      });
      const { league, team } = decide(rows);
      expect(team, JSON.stringify(rows)).toEqual(league);
    }
  });
});
