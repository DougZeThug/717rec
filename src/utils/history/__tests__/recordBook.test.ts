import { describe, expect, it } from 'vitest';

import {
  buildRecordBook,
  computeHighestSeasonPowerScore,
  computeMostCareerWins,
  computeMostTitles,
  type RecordBookSource,
  type RecordPlayoffMatch,
  type RecordRegularMatch,
  type RecordSeason,
  type RecordSeasonStat,
} from '../recordBook';

/*
 * A small league, worked out by hand.
 *
 * Seasons, oldest first:
 *   S0 "Spring 2024"  only season totals were kept (no match rows)
 *   S1 "Fall 2024"    match rows + a double-elimination bracket b1
 *   S2 "Spring 2025"  match rows, no bracket
 *   S3 "Fall 2025"    the active season (still being played)
 *
 * Teams: A "Aces (renamed)" (renamed since its titles; same id), B "Bags",
 *        C "Corn", H "Hidden Hitters" (moved to Hidden since; its games are
 *        real and count).
 *
 * Titles (champion flag): A in S0 and S2, B in S0 and S1, C in S2.
 *   -> Most championships: A and B, joint, 2.
 *
 * S1 regular season, by date:
 *   A beats H, A beats C, A ties B (no winner), A beats B, C beats A,
 *   B beats C (a winner-only result), B beats H.
 *   A: W W (tie skipped) W L     -> run 3.
 *   B: (tie skipped) L W W.
 * S1 playoffs (stored scrambled on purpose; a team plays winners, then
 *   losers, then finals):
 *   winners r1 p1 B beats C        winners r1 p2 A has a bye (no opponent)
 *   winners r2 p1 A beats B        losers  r1 p1 B beats C
 *   losers  r2 p1 B beats H        finals  r1 p1 B beats A (forces a reset)
 *   finals  r2 p1 B beats A (the reset final: a second real match)
 *   B: W L W W W W                 -> playoff run 4 (its regular W W runs
 *                                     into the first playoff W for 3).
 *   A: (bye dropped) W L L         -> its best stays the regular 3.
 *   Read "round, position" alone, B would be W W W (all round 1, finals
 *   first) then W W L: a false 5.
 *
 * S2 regular season: A beats C, A beats H, A beats B, H beats C, H beats B.
 *   A: W W W -> 3.   H: W W -> 2.
 *
 * Longest streak in one season: 4, B in Fall 2024 (playoffs). Unique.
 *
 * Power Score (stored 0-1), completed seasons only:
 *   S1: A 0.87349, B 0.8731   (both print "87.3"; neither is the record)
 *   S2: C 0.875, H 0.875      (equal stored: joint)
 *   S3 (active): B 0.99       (not counted)
 *   -> Highest season Power Score: 0.875, C and H, joint (Spring 2025).
 */

const season = (
  id: string,
  name: string,
  startDate: string,
  isActive = false,
  playoffsActive = false
): RecordSeason => ({ id, name, startDate, endDate: null, isActive, playoffsActive });

const S0 = season('s0', 'Spring 2024', '2024-03-01');
const S1 = season('s1', 'Fall 2024', '2024-09-01');
const S2 = season('s2', 'Spring 2025', '2025-03-01');
const S3 = season('s3', 'Fall 2025', '2025-09-01', true);

const stat = (
  teamId: string,
  seasonId: string,
  champion: boolean,
  powerScore: number | null,
  matchWins = 5,
  matchLosses = 3
): RecordSeasonStat => ({
  teamId,
  seasonId,
  champion,
  powerScore,
  matchWins,
  matchLosses,
  divisionName: null,
  gameWins: 0,
  gameLosses: 0,
});

let regularId = 0;
const reg = (
  seasonId: string,
  date: string,
  team1Id: string,
  team2Id: string,
  winnerId: string | null
): RecordRegularMatch => {
  regularId += 1;
  return {
    id: `m${String(regularId).padStart(2, '0')}`,
    seasonId,
    date,
    team1Id,
    team2Id,
    winnerId,
  };
};

const po = (
  id: string,
  matchType: string,
  round: number,
  position: number,
  team1Id: string | null,
  team2Id: string | null,
  winnerId: string | null
): RecordPlayoffMatch => ({
  id,
  bracketId: 'b1',
  matchType,
  round,
  position,
  team1Id,
  team2Id,
  winnerId,
});

const source = (): RecordBookSource => ({
  seasons: [S3, S1, S0, S2], // any order: the book sorts by start date
  teams: [
    { id: 'A', name: 'Aces (renamed)' },
    { id: 'B', name: 'Bags', logoUrl: 'bags.png' },
    { id: 'C', name: 'Corn' },
    { id: 'H', name: 'Hidden Hitters' },
  ],
  seasonStats: [
    stat('A', 's0', true, null),
    stat('B', 's0', true, null),
    stat('A', 's1', false, 0.87349, 6, 3),
    stat('B', 's1', true, 0.8731, 8, 2),
    // Four of its losses are stored. With three in the record, a win would be lost somewhere,
    // and it could be a win more for A or B.
    stat('C', 's1', false, 0.5, 4, 4),
    stat('A', 's2', true, 0.8, 3, 0),
    stat('C', 's2', true, 0.875, 4, 4),
    stat('H', 's2', false, 0.875, 2, 1),
    stat('B', 's3', false, 0.99, 1, 0),
  ],
  regularMatches: [
    reg('s1', '2024-09-05T23:00:00Z', 'A', 'H', 'A'),
    reg('s1', '2024-09-12T23:00:00Z', 'C', 'A', 'A'),
    reg('s1', '2024-09-19T23:00:00Z', 'A', 'B', null), // a tie: skipped
    reg('s1', '2024-09-26T23:00:00Z', 'B', 'A', 'A'),
    reg('s1', '2024-10-03T23:00:00Z', 'A', 'C', 'C'),
    reg('s1', '2024-10-03T23:30:00Z', 'B', 'C', 'B'), // winner only, no game counts
    reg('s1', '2024-10-10T23:00:00Z', 'H', 'B', 'B'),
    reg('s2', '2025-03-05T23:00:00Z', 'A', 'C', 'A'),
    reg('s2', '2025-03-12T23:00:00Z', 'H', 'A', 'A'),
    reg('s2', '2025-03-19T23:00:00Z', 'A', 'B', 'A'),
    reg('s2', '2025-03-05T23:30:00Z', 'H', 'C', 'H'),
    reg('s2', '2025-03-12T23:30:00Z', 'B', 'H', 'H'),
  ],
  playoffMatches: [
    po('p7', 'finals', 2, 1, 'A', 'B', 'B'), // the reset final
    po('p6', 'finals', 1, 1, 'A', 'B', 'B'),
    po('p5', 'losers', 2, 1, 'B', 'H', 'B'),
    po('p4', 'losers', 1, 1, 'C', 'B', 'B'),
    po('p3', 'winners', 2, 1, 'A', 'B', 'A'),
    po('p2', 'winners', 1, 2, 'A', null, 'A'), // a bye
    po('p1', 'winners', 1, 1, 'B', 'C', 'B'),
  ],
  brackets: [{ id: 'b1', seasonId: 's1' }],
});

describe('buildRecordBook on the hand-worked league', () => {
  const book = buildRecordBook(source(), [
    { teamId: 'A', wins: 20, losses: 6 },
    { teamId: 'H', wins: 20, losses: 9 },
    { teamId: 'B', wins: 19, losses: 4 },
  ]);

  it('shares Most championships between every team on the top count', () => {
    expect(book.titles?.value).toBe(2);
    expect(
      book.titles?.holders.map((h) => [h.teamName, h.firstSeasonName, h.latestSeasonName])
    ).toEqual([
      // The renamed team shows its current name; its titles stay under its id.
      ['Aces (renamed)', 'Spring 2024', 'Spring 2025'],
      ['Bags', 'Spring 2024', 'Fall 2024'],
    ]);
  });

  it('counts a title from a season that kept only totals', () => {
    // Spring 2024 has no match rows; both of its titles still count.
    expect(book.titles?.holders.every((h) => h.firstSeasonName === 'Spring 2024')).toBe(true);
  });

  it('gives the longest one-season streak to B in Fall 2024, played in the playoffs', () => {
    expect(book.streak).toEqual({
      value: 4,
      holders: [
        {
          teamId: 'B',
          teamName: 'Bags',
          hasPage: true,
          logoUrl: 'bags.png',
          seasonId: 's1',
          seasonName: 'Fall 2024',
          part: 'playoffs',
          games: expect.any(Array),
        },
      ],
    });
  });

  // The proof under the record: B's whole season in the order it was counted.
  // The earlier run of 3 (m06, m07, p1) is not the record, so it is not marked.
  it('lists the streak holder’s season in order, with the run marked', () => {
    const games = book.streak?.holders[0].games ?? [];
    expect(games.map((g) => [g.matchId, g.won, g.playoff, g.inRun])).toEqual([
      ['m04', false, false, false],
      ['m06', true, false, false],
      ['m07', true, false, false],
      ['p1', true, true, false],
      ['p3', false, true, false],
      ['p4', true, true, true],
      ['p5', true, true, true],
      ['p6', true, true, true],
      ['p7', true, true, true],
    ]);
    expect(games[0]).toEqual({
      matchId: 'm04',
      opponentName: 'Aces (renamed)',
      won: false,
      date: '2024-09-26T23:00:00Z',
      playoff: false,
      inRun: false,
    });
    expect(games[5].date).toBeNull();
  });

  it('skips a tie inside a run, counts a win over a now-Hidden team, and drops a bye', () => {
    // A in Fall 2024: beat H, beat C, tie with B (skipped), beat B = 3, then a loss.
    // The playoff bye is not a game, so A's playoff run is 1 (beat B), not 2.
    const aOnly = buildRecordBook({
      ...source(),
      seasonStats: [],
      regularMatches: source().regularMatches.filter((m) => m.seasonId === 's1'),
      playoffMatches: source().playoffMatches.filter((m) => m.team1Id === 'A' && !m.team2Id),
    });
    expect(aOnly.streak?.value).toBe(3);
    expect(aOnly.streak?.holders.map((h) => h.teamId)).toEqual(['A']);
  });

  it('states the streak coverage from the first season with match rows', () => {
    expect(book.coverage).toEqual({
      seasonCount: 4,
      firstSeasonName: 'Spring 2024',
      latestSeasonName: 'Fall 2025',
      streakFirstSeasonName: 'Fall 2024',
      completedSeasonCount: 3,
    });
  });

  it('decides the Power Score record by the stored value, joint only when equal stored', () => {
    // 0.87349 and 0.8731 both print 87.3, but neither is the record: 0.875 is,
    // held jointly by C and H. The active season's 0.99 does not count.
    expect(book.powerScore?.value).toBe(0.875);
    expect(
      book.powerScore?.holders.map((h) => [h.teamName, h.seasonName, h.wins, h.losses])
    ).toEqual([
      ['Corn', 'Spring 2025', 4, 4],
      ['Hidden Hitters', 'Spring 2025', 2, 1],
    ]);
  });

  it('lists every joint holder of Most career wins, Hidden teams included', () => {
    expect(book.careerWins?.value).toBe(20);
    expect(book.careerWins?.holders.map((h) => [h.teamName, h.losses])).toEqual([
      ['Aces (renamed)', 6],
      ['Hidden Hitters', 9],
    ]);
  });

  it('leaves Most career wins empty until the career rankings arrive', () => {
    expect(buildRecordBook(source()).careerWins).toBeNull();
  });
});

describe('the playoff order for one team', () => {
  // The finals restart at round 1. Read "round, position" alone, B's grand
  // final (finals r1) would come before its winners r2 loss: a false run of 5.
  it('reads winners, then losers, then finals, so a reset final is the last two games', () => {
    const playoffOnly = buildRecordBook({
      ...source(),
      seasonStats: [],
      regularMatches: [],
    });
    // B: winners r1 W, winners r2 L, losers W W, finals W, reset final W = 4.
    expect(playoffOnly.streak?.value).toBe(4);
    expect(playoffOnly.streak?.holders[0].part).toBe('playoffs');
  });

  it('counts the reset final as a second match, not a duplicate', () => {
    const noReset = buildRecordBook({
      ...source(),
      seasonStats: [],
      regularMatches: [],
      playoffMatches: source().playoffMatches.filter((m) => m.id !== 'p7'),
    });
    expect(noReset.streak?.value).toBe(3);
  });

  it('reads the play-in rounds before the winners bracket', () => {
    // C: play-in W, play-in-2 W, winners r1 W, winners r2 W, winners r3 L = 4.
    // Filed with the losers bracket, the play-ins would read after the loss: 2.
    const playIns = buildRecordBook({
      ...source(),
      seasonStats: [],
      regularMatches: [],
      playoffMatches: [
        po('q5', 'winners', 3, 1, 'C', 'H', 'H'),
        po('q4', 'winners', 2, 1, 'C', 'B', 'C'),
        po('q3', 'winners', 1, 1, 'C', 'A', 'C'),
        po('q2', 'play-in', 1, 1, 'C', 'B', 'C'),
        po('q1', 'play-in-2', 1, 1, 'C', 'H', 'C'),
      ],
    });
    expect(playIns.streak?.value).toBe(4);
    expect(playIns.streak?.holders.map((h) => [h.teamId, h.part])).toEqual([['C', 'playoffs']]);
  });

  it('reads the first play-in round before the second', () => {
    // C: regular W W, play-in W, play-in-2 L = 3, regular season into the
    // playoffs. The ids sort play-in-2 first on purpose: read that way, 2.
    const twoPlayIns = buildRecordBook({
      ...source(),
      seasonStats: [],
      regularMatches: [
        reg('s1', '2024-09-05T23:00:00Z', 'C', 'A', 'C'),
        reg('s1', '2024-09-12T23:00:00Z', 'B', 'C', 'C'),
      ],
      playoffMatches: [
        po('q1', 'play-in-2', 1, 1, 'C', 'H', 'H'),
        po('q2', 'play-in', 1, 1, 'C', 'A', 'C'),
      ],
    });
    expect(twoPlayIns.streak?.value).toBe(3);
    expect(twoPlayIns.streak?.holders.map((h) => [h.teamId, h.part])).toEqual([['C', 'both']]);
  });
});

describe('matches that share one stored start time', () => {
  // Old seasons stored only the night (every match at 04:00 UTC). The real
  // order of two matches on one night is unknown, so it must not decide a record.
  const night = (id: string, date: string, winner: 'A' | 'C'): RecordRegularMatch => ({
    id,
    seasonId: 's2',
    date,
    team1Id: 'A',
    team2Id: 'C',
    winnerId: winner,
  });
  const streakOf = (matches: RecordRegularMatch[]) =>
    buildRecordBook({ ...source(), seasonStats: [], playoffMatches: [], regularMatches: matches })
      .streak;

  it('counts a win and a loss on the same time as one loss, whatever their stored order', () => {
    const rest = [
      night('n3', '2025-03-08T04:00:00Z', 'A'),
      night('n4', '2025-03-15T04:00:00Z', 'A'),
    ];
    // The ids decide which reads first by id: win first in one, loss first in the other.
    const winFirst = [
      night('n1', '2025-03-01T04:00:00Z', 'A'),
      night('n2', '2025-03-01T04:00:00Z', 'C'),
    ];
    const lossFirst = [
      night('n1', '2025-03-01T04:00:00Z', 'C'),
      night('n2', '2025-03-01T04:00:00Z', 'A'),
    ];
    // Read by id alone, loss-first would give A a run of 3. Neither order may.
    const fromWinFirst = streakOf([...winFirst, ...rest]);
    const fromLossFirst = streakOf([...lossFirst, ...rest]);
    expect(fromWinFirst?.value).toBe(2);
    // The same holders either way. Only the listed matches differ, because
    // the stored results differ.
    const withoutGames = (streak: typeof fromWinFirst) =>
      streak?.holders.map(({ games: _games, ...holder }) => holder);
    expect(withoutGames(fromLossFirst)).toEqual(withoutGames(fromWinFirst));
    // Both matches on the shared time are listed, and neither is in the run.
    expect(fromWinFirst?.holders[0].games.map((g) => [g.matchId, g.won, g.inRun])).toEqual([
      ['n1', true, false],
      ['n2', false, false],
      ['n3', true, true],
      ['n4', true, true],
    ]);
  });

  it('counts every win on one time when there was no loss on it', () => {
    const streak = streakOf([
      night('n1', '2025-03-01T04:00:00Z', 'A'),
      night('n2', '2025-03-01T04:00:00Z', 'A'),
      night('n3', '2025-03-08T04:00:00Z', 'A'),
    ]);
    expect(streak?.value).toBe(3);
  });
});

describe('computeHighestSeasonPowerScore', () => {
  const seasons = [S1];
  const teams = new Map([
    ['A', { name: 'Aces' }],
    ['B', { name: 'Bags' }],
  ]);

  it('does not make two scores joint because they round the same', () => {
    const record = computeHighestSeasonPowerScore(
      [stat('A', 's1', false, 0.87349), stat('B', 's1', false, 0.8731)],
      seasons,
      teams
    );
    expect((record?.value ?? 0) * 100).toBeCloseTo(87.349);
    expect(record?.holders.map((h) => h.teamId)).toEqual(['A']);
  });

  it('makes two equal stored scores joint', () => {
    const record = computeHighestSeasonPowerScore(
      [stat('A', 's1', false, 0.875), stat('B', 's1', false, 0.875)],
      seasons,
      teams
    );
    expect(record?.holders.map((h) => h.teamId)).toEqual(['A', 'B']);
  });

  it('leaves out a partly archived season whose playoffs are still open', () => {
    // A partial archive sets is_active false but keeps playoffs_active true:
    // its playoff results can still move the score, so it is not completed.
    const openPlayoffs = season('s4', 'Winter 2025', '2025-12-01', false, true);
    const record = computeHighestSeasonPowerScore(
      [stat('A', 's1', false, 0.8), stat('B', 's4', false, 0.95)],
      [S1, openPlayoffs],
      teams
    );
    expect(record?.value).toBe(0.8);
    expect(record?.holders.map((h) => [h.teamId, h.seasonName])).toEqual([['A', 'Fall 2024']]);
    expect(
      buildRecordBook({ ...source(), seasons: [...source().seasons, openPlayoffs] }).coverage
        .completedSeasonCount
    ).toBe(3);
  });

  it('has no record when no completed season has a score', () => {
    expect(computeHighestSeasonPowerScore([stat('A', 's3', false, 0.9)], [S3], teams)).toBeNull();
    expect(
      computeHighestSeasonPowerScore([stat('A', 's1', false, null)], seasons, teams)
    ).toBeNull();
  });
});

describe('computeMostTitles and computeMostCareerWins', () => {
  it('has no titles record before any title', () => {
    expect(computeMostTitles([stat('A', 's1', false, 0.5)], [S1], new Map())).toBeNull();
  });

  it('names a team with no team row "Unknown team" and gives it no page', () => {
    const record = computeMostCareerWins([{ teamId: 'gone', wins: 3, losses: 1 }], new Map());
    expect(record?.holders).toEqual([
      { teamId: 'gone', teamName: 'Unknown team', hasPage: false, logoUrl: null, losses: 1 },
    ]);
  });

  it('has no career wins record before any win', () => {
    expect(computeMostCareerWins([{ teamId: 'A', wins: 0, losses: 2 }], new Map())).toBeNull();
  });
});

describe('records from incomplete or unusual rows', () => {
  const empty: RecordBookSource = {
    seasons: [],
    teams: [],
    seasonStats: [],
    regularMatches: [],
    playoffMatches: [],
    brackets: [],
  };
  const playoffStreak = (playoffMatches: RecordPlayoffMatch[]) =>
    buildRecordBook({ ...source(), seasonStats: [], regularMatches: [], playoffMatches }).streak;

  it('has no records and no coverage names before the first season', () => {
    expect(buildRecordBook(empty, [])).toEqual({
      titles: null,
      careerWins: null,
      streak: null,
      powerScore: null,
      isTitlesInReview: false,
      isCareerWinsInReview: false,
      isPowerScoreInReview: false,
      coverage: {
        seasonCount: 0,
        firstSeasonName: null,
        latestSeasonName: null,
        streakFirstSeasonName: null,
        completedSeasonCount: 0,
      },
    });
  });

  it('lists joint streak holders by season, then by team', () => {
    const book = buildRecordBook({
      ...source(),
      seasonStats: [],
      playoffMatches: [],
      regularMatches: [
        reg('s2', '2025-03-05T23:00:00Z', 'B', 'C', 'C'),
        reg('s2', '2025-03-12T23:00:00Z', 'C', 'B', 'C'),
        reg('s1', '2024-09-05T23:00:00Z', 'B', 'H', 'B'),
        reg('s1', '2024-09-12T23:00:00Z', 'H', 'B', 'B'),
        reg('s1', '2024-09-05T23:30:00Z', 'A', 'H', 'A'),
        reg('s1', '2024-09-12T23:30:00Z', 'H', 'A', 'A'),
      ],
    });

    expect(book.streak?.value).toBe(2);
    expect(book.streak?.holders.map((h) => [h.teamId, h.seasonName])).toEqual([
      ['A', 'Fall 2024'],
      ['B', 'Fall 2024'],
      ['C', 'Spring 2025'],
    ]);
  });

  it('puts a season with no usable start date first, by name', () => {
    const book = buildRecordBook({
      ...empty,
      seasons: [
        S1,
        { ...S0, id: 'x', name: 'Winter 2023', startDate: null },
        { ...S0, id: 'y', name: 'Alpha League', startDate: 'TBD' },
      ],
    });

    expect(book.coverage.firstSeasonName).toBe('Alpha League');
    expect(book.coverage.latestSeasonName).toBe('Fall 2024');
  });

  it('orders joint holders with the same name by team id', () => {
    // Two teams whose rows are gone: both read "Unknown team".
    const record = computeMostCareerWins(
      [
        { teamId: 'gone-b', wins: 3, losses: 1 },
        { teamId: 'gone-a', wins: 3, losses: 2 },
      ],
      new Map()
    );

    expect(record?.holders.map((h) => [h.teamId, h.teamName])).toEqual([
      ['gone-a', 'Unknown team'],
      ['gone-b', 'Unknown team'],
    ]);
  });

  it('still counts a title whose season row is gone, as "Unknown season"', () => {
    const record = computeMostTitles(
      [
        stat('A', 's1', true, null),
        stat('A', 's-gone', true, null),
        stat('B', 's-gone', true, null),
        stat('B', 's-gone-2', true, null),
      ],
      [S0, S1],
      new Map([
        ['A', { name: 'Aces' }],
        ['B', { name: 'Bags' }],
      ])
    );

    expect(record?.value).toBe(2);
    expect(record?.holders.map((h) => [h.teamId, h.firstSeasonName, h.latestSeasonName])).toEqual([
      ['A', 'Unknown season', 'Fall 2024'],
      ['B', 'Unknown season', 'Unknown season'],
    ]);
  });

  it('drops a playoff match with no bracket, or whose bracket is gone', () => {
    // B: two wins in brackets that cannot be placed in a season, then one real win.
    const streak = playoffStreak([
      { ...po('p-none', 'winners', 1, 1, 'B', 'C', 'B'), bracketId: null },
      { ...po('p-gone', 'winners', 2, 1, 'B', 'C', 'B'), bracketId: 'b-gone' },
      po('p-real', 'winners', 3, 1, 'B', 'C', 'B'),
    ]);

    expect(streak?.value).toBe(1);
    expect(streak?.holders.map((h) => h.teamId)).toEqual(['B']);
  });

  it('reads a playoff match with no type with the losers bracket', () => {
    // B: winners W, (no type) L, finals W W = 2. Read first, the loss would give 3.
    const streak = playoffStreak([
      po('f2', 'finals', 2, 1, 'B', 'A', 'B'),
      po('f1', 'finals', 1, 1, 'B', 'A', 'B'),
      { ...po('n1', 'winners', 1, 1, 'B', 'H', 'H'), matchType: null },
      po('w1', 'winners', 1, 1, 'B', 'C', 'B'),
    ]);

    expect(streak?.value).toBe(2);
    expect(streak?.holders.map((h) => h.teamId)).toEqual(['B']);
  });

  it('reads a missing position as the first, and a full tie by id', () => {
    // B in winners round 1: x0 (no position) W, then x1 L and x2 W (both
    // position 1, so the id decides), then finals W W = 3. A missing position
    // read last gives 4; the stored order instead of the id gives 2. H's x9 (no
    // position) is filed before x1 for H too, so H reaches 2, not the record.
    const streak = playoffStreak([
      po('x2', 'winners', 1, 1, 'B', 'C', 'B'),
      { ...po('x0', 'winners', 1, 1, 'B', 'A', 'B'), position: null },
      po('x1', 'winners', 1, 1, 'B', 'H', 'H'),
      { ...po('x9', 'winners', 1, 1, 'H', 'A', 'H'), position: null },
      po('f1', 'finals', 1, 1, 'B', 'A', 'B'),
      po('f2', 'finals', 2, 1, 'B', 'A', 'B'),
    ]);

    expect(streak?.value).toBe(3);
    expect(streak?.holders.map((h) => h.teamId)).toEqual(['B']);
  });

  it('reads a missing round as the first round', () => {
    // B: winners W, losers (no round) L, losers r1 W, losers r2 W = 2.
    // Read last, the loss would give 3. l9 (no round) is another team's game.
    const streak = playoffStreak([
      { ...po('l0', 'losers', 1, 1, 'B', 'H', 'H'), round: null },
      po('l2', 'losers', 2, 1, 'B', 'C', 'B'),
      po('l1', 'losers', 1, 1, 'B', 'A', 'B'),
      { ...po('l9', 'losers', 1, 1, 'C', 'A', 'A'), round: null },
      po('w1', 'winners', 1, 1, 'B', 'C', 'B'),
    ]);

    expect(streak?.value).toBe(2);
    expect(streak?.holders.map((h) => h.teamId)).toEqual(['B']);
  });
});
