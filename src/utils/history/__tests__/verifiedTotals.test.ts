import { describe, expect, it } from 'vitest';

import { buildOffseasonStories } from '../offseasonStories';
import {
  buildRecordBook,
  type RecordBookSource,
  type RecordPlayoffMatch,
  type RecordRegularMatch,
  type RecordSeason,
  type RecordSeasonStat,
} from '../recordBook';
import { checkTotals } from '../verifiedTotals';

/*
 * Four teams, one season, worked out by hand.
 *
 * Regular season, played twice: A beats B, C beats D, A beats C, B beats D.
 * Playoffs: A beats D, B beats C, C beats D, B beats A, A beats C, then A beats
 * B in both finals.
 *   Totals: A 8–1, B 4–4, C 3–4, D 0–6. A is the champion.
 * With the deciding final turned round:
 *   Totals: A 7–2, B 5–3, C 3–4, D 0–6. B is the champion.
 */

const TODAY = '2026-12-30';

const season = (id: string, name: string, startDate: string): RecordSeason => ({
  id,
  name,
  startDate,
  endDate: null,
  isActive: false,
  playoffsActive: false,
});
const FALL = season('fall', 'Fall 2026', '2026-09-03');
const SPRING = season('spring', 'Spring 2026', '2026-03-05');

const row = (
  teamId: string,
  [matchWins, matchLosses]: [number, number],
  extra: Partial<RecordSeasonStat> = {}
): RecordSeasonStat => ({
  teamId,
  seasonId: 'fall',
  divisionName: 'Competitive',
  champion: false,
  powerScore: null,
  matchWins,
  matchLosses,
  gameWins: 0,
  gameLosses: 0,
  ...extra,
});

const beats = (winnerId: string, loserId: string, round = 1): RecordRegularMatch => ({
  id: `r${round} ${winnerId}-${loserId}`,
  seasonId: 'fall',
  date: `2026-09-${10 + round}T23:00:00Z`,
  team1Id: winnerId,
  team2Id: loserId,
  winnerId,
});
const REGULAR = [1, 2].flatMap((round) => [
  beats('a', 'b', round),
  beats('c', 'd', round),
  beats('a', 'c', round),
  beats('b', 'd', round),
]);

const playoff = (
  winnerId: string,
  loserId: string,
  matchType: string,
  round: number
): RecordPlayoffMatch => ({
  id: `${matchType} ${round} ${winnerId}-${loserId}`,
  bracketId: 'main',
  matchType,
  round,
  position: 1,
  team1Id: winnerId,
  team2Id: loserId,
  winnerId,
});
const playoffs = (champion: 'a' | 'b'): RecordPlayoffMatch[] => [
  playoff('a', 'd', 'winners', 1),
  { ...playoff('b', 'c', 'winners', 1), position: 2 },
  playoff('c', 'd', 'losers', 1),
  playoff('b', 'a', 'winners', 2),
  playoff('a', 'c', 'losers', 2),
  playoff('a', 'b', 'finals', 1),
  champion === 'a' ? playoff('a', 'b', 'finals', 2) : playoff('b', 'a', 'finals', 2),
];

/** The season rows as they are written when that team wins the deciding final. */
const totals = (champion: 'a' | 'b'): RecordSeasonStat[] => [
  row('a', champion === 'a' ? [8, 1] : [7, 2], { champion: champion === 'a' }),
  row('b', champion === 'a' ? [4, 4] : [5, 3], { champion: champion === 'b' }),
  row('c', [3, 4]),
  row('d', [0, 6]),
];

/** `stored`: the champion in the season rows. `result`: the champion in the results. */
const league = (
  stored: 'a' | 'b',
  result: 'a' | 'b',
  parts: Partial<RecordBookSource> = {}
): RecordBookSource => ({
  seasons: [SPRING, FALL],
  teams: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: `Team ${id.toUpperCase()}` })),
  seasonStats: totals(stored),
  regularMatches: REGULAR,
  playoffMatches: playoffs(result),
  brackets: [{ id: 'main', seasonId: 'fall', format: 'Double Elimination' }],
  ...parts,
});

/** Season rows of the year before, which have no stored results and so prove nothing wrong. */
const spring = (teamId: string, wins: number, extra: Partial<RecordSeasonStat> = {}) =>
  row(teamId, [wins, 2], { seasonId: 'spring', ...extra });

const tell = (source: RecordBookSource, doubted?: { teamId: string; seasonId: string }[]) => {
  const stories = buildOffseasonStories(source, TODAY, doubted);
  if (!stories) throw new Error('no stories');
  return stories;
};
/** "8 Team A, Team E", or "under review". */
const wins = (...args: Parameters<typeof tell>): string | undefined => {
  const { numbers, numbersInReview } = tell(...args);
  if (numbersInReview.includes('Match wins')) return 'under review';
  const record = numbers.find(({ label }) => label === 'Match wins');
  return record && `${record.value} ${record.holders.map(({ team }) => team.teamName).join(', ')}`;
};
const score = (...args: Parameters<typeof tell>): string | undefined => {
  const { numbers, numbersInReview } = tell(...args);
  if (numbersInReview.includes('Power Score')) return 'under review';
  const record = numbers.find(({ label }) => label === 'Power Score');
  return record && `${record.value} ${record.holders.map(({ team }) => team.teamName).join(', ')}`;
};

describe('match wins after a corrected result', () => {
  it('credits the wins the results hold, in both directions', () => {
    expect(wins(league('a', 'a'))).toBe('8 Team A');
    expect(wins(league('a', 'b'))).toBe('7 Team A');
    expect(wins(league('b', 'a'))).toBe('8 Team A');
  });

  it('changes no source row', () => {
    const source = league('a', 'b');
    const before = structuredClone(source);
    tell(source);
    expect(source).toEqual(before);
  });

  it('takes the corrected team out of a shared record, and lets a new one in', () => {
    const shared = (wins_: number) => [...totals('a'), spring('e', wins_)];
    expect(wins(league('a', 'a', { seasonStats: shared(8) }))).toBe('8 Team E, Team A');
    expect(wins(league('a', 'b', { seasonStats: shared(8) }))).toBe('8 Team E');
    expect(wins(league('a', 'b', { seasonStats: shared(7) }))).toBe('7 Team E, Team A');
  });

  it('reads the new record when the season is worked out again', () => {
    const { numbers, numbersInReview, champions } = tell(league('b', 'b'));
    expect(wins(league('b', 'b'))).toBe('7 Team A');
    expect(numbersInReview).toEqual([]);
    expect(numbers).toHaveLength(2);
    expect(champions?.champions).toMatchObject([{ teamName: 'Team B', record: '5–3' }]);
  });
});

describe('results that do not tell the whole season', () => {
  const without = (id: string) => REGULAR.filter((match) => match.id !== id);

  it('keeps a stored record that a missing match does not deny', () => {
    expect(wins(league('a', 'a', { regularMatches: without('r1 a-b') }))).toBe('8 Team A');
    expect(wins(league('a', 'a', { regularMatches: [], playoffMatches: [] }))).toBe('8 Team A');
  });

  // A lost twice in the results and once in its record, with one match missing: 6 or 7 wins.
  const torn = { regularMatches: without('r1 a-b') };

  // B beats A in the deciding final now, and one win of B is not stored. B has as many wins in
  // the results as in its record, and only the win that A lost says that it can be one more.
  it('holds the record of a team that can have the win that another one lost', () => {
    const check = checkTotals(league('a', 'b', { regularMatches: without('r1 b-d') }));
    const [a, b, c, d] = totals('a').map(check);
    expect(a.record).toEqual({ wins: 7, losses: 2 });
    expect(b).toMatchObject({ record: null, fewestWins: 4, mostWins: 5, fewestLosses: 3 });
    // D has the same gap and beat nobody.
    expect([c, d].map((team) => team.isStale)).toEqual([false, false]);
  });

  // A beat B twice, D beat C. All three went the other way, and matches of B and D against E
  // are not stored. The win that C gained must not hide one of the two that B can have more.
  it('counts both wins that a team can have, also when another change goes the other way', () => {
    const stats = [row('a', [2, 0]), row('b', [2, 2]), row('c', [0, 1]), row('d', [2, 1])];
    const check = checkTotals({
      ...league('a', 'a'),
      seasonStats: [...stats, row('e', [1, 3])],
      regularMatches: [beats('b', 'a', 1), beats('b', 'a', 2), beats('c', 'd')],
      playoffMatches: [],
    });
    const [a, b, c] = stats.map(check);
    expect(a.record).toEqual({ wins: 0, losses: 2 });
    expect(c.record).toEqual({ wins: 1, losses: 0 });
    expect(b).toMatchObject({ record: null, fewestWins: 2, mostWins: 4, fewestLosses: 0 });
  });

  it('names nobody when the results deny a record and cannot replace it', () => {
    expect(wins(league('a', 'b', torn))).toBe('under review');
  });

  it('withholds the record only while that team could hold or share it', () => {
    const other = (count: number) => ({
      ...torn,
      seasonStats: [...totals('a'), spring('e', count)],
    });
    expect(wins(league('a', 'b', other(7)))).toBe('under review');
    expect(wins(league('a', 'b', other(8)))).toBe('8 Team E');
  });

  it('withholds it when there are more results than the record counts', () => {
    const extra = { regularMatches: [...REGULAR, beats('a', 'd', 3)] };
    expect(wins(league('a', 'a', extra))).toBe('under review');
  });

  it('counts a repeated row once', () => {
    const regularMatches = [...REGULAR, REGULAR[0], REGULAR[2]];
    expect(wins(league('a', 'a', { regularMatches }))).toBe('8 Team A');
    expect(wins(league('a', 'b', { regularMatches }))).toBe('7 Team A');
  });

  it.each([
    [
      'a Hidden opponent',
      [...totals('a').slice(0, 3), row('d', [0, 6], { divisionName: 'Hidden' })],
    ],
    ['an opponent that withdrew and has no season row', totals('a').slice(0, 3)],
  ])('counts the wins over %s', (_name, seasonStats) => {
    expect(wins(league('a', 'a', { seasonStats }))).toBe('8 Team A');
    expect(wins(league('a', 'b', { seasonStats }))).toBe('7 Team A');
  });

  it('counts no bye and no tie as a result', () => {
    const regularMatches = [
      ...REGULAR,
      { ...beats('a', 'd', 4), team2Id: null },
      { ...beats('a', 'd', 5), winnerId: null },
    ];
    expect(wins(league('a', 'a', { regularMatches }))).toBe('8 Team A');
  });
});

describe('a win that was corrected to a tie', () => {
  const [first, ...others] = REGULAR;
  const tied = [...others, { ...first, winnerId: null, isLevel: true }];

  it('does not keep the win', () => {
    const story = tell(league('a', 'a', { regularMatches: tied }));
    expect(story.numbersInReview).toContain('Match wins');
    expect(story.numbers.map(({ label }) => label)).not.toContain('Match wins');
  });

  it('is no doubt about a season that counted the tie from the start', () => {
    const seasonStats = [row('a', [7, 1]), row('b', [4, 3]), row('c', [3, 4]), row('d', [0, 6])];
    expect(wins(league('a', 'a', { regularMatches: tied, seasonStats }))).toBe('7 Team A');
  });
});

describe('when a newer read denies the title', () => {
  const doubted = [{ teamId: 'a', seasonId: 'fall' }];

  it('names nobody that the older results could be wrong about', () => {
    expect(wins(league('a', 'a'), doubted)).toBe('under review');
    expect(tell(league('a', 'a'), doubted).numbersInReview).toContain('Straight wins');
  });

  it('keeps a record that no team of that season could reach', () => {
    const seasonStats = [...totals('a'), spring('e', 9)];
    expect(wins(league('a', 'a', { seasonStats }), doubted)).toBe('9 Team E');
  });

  it.each([
    ['withholds the longest run while that team could hold it', 8, true],
    ['keeps a longest run that the team cannot reach', 9, false],
  ])('%s', (_name, run, isWithheld) => {
    const inARow = Array.from({ length: run }, (_, index) => ({
      ...beats('e', 'f', index),
      seasonId: 'spring',
      date: `2026-04-${10 + index}T23:00:00Z`,
    }));
    const source = league('a', 'a', {
      seasonStats: [...totals('a'), spring('e', run)],
      regularMatches: [...REGULAR, ...inARow],
    });
    const { numbers, numbersInReview } = tell(source, doubted);
    expect(numbersInReview.includes('Straight wins')).toBe(isWithheld);
    expect(numbers.some(({ label }) => label === 'Straight wins')).toBe(!isWithheld);
  });
});

describe('Power Score after a corrected result', () => {
  const scored = (stored: 'a' | 'b', scores: number[], older: number | null) => ({
    seasonStats: [
      ...totals(stored).map((stat, index) => ({ ...stat, powerScore: scores[index] })),
      spring('e', 5, { powerScore: older }),
    ],
  });
  const FROZEN = [0.8, 0.5, 0.4, 0.1];

  it('names nobody while the corrected season could hold the highest', () => {
    expect(score(league('a', 'a', scored('a', FROZEN, 0.7)))).toBe('80.0 Team A');
    expect(score(league('a', 'b', scored('a', FROZEN, 0.7)))).toBe('under review');
    expect(buildRecordBook(league('a', 'b', scored('a', FROZEN, 0.7)))).toMatchObject({
      powerScore: null,
      isPowerScoreInReview: true,
    });
  });

  it('withholds it too for a team that the correction could lift over it', () => {
    // B won one more than its stored 4–4: its score can only be higher now.
    expect(score(league('a', 'b', scored('a', [0.3, 0.68, 0.4, 0.1], 0.7)))).toBe('under review');
  });

  it('keeps an older score that the corrected season cannot reach', () => {
    expect(score(league('a', 'b', scored('a', FROZEN, 0.95)))).toBe('95.0 Team E');
    expect(buildRecordBook(league('a', 'b', scored('a', FROZEN, 0.95)))).toMatchObject({
      powerScore: { value: 0.95 },
      isPowerScoreInReview: false,
    });
  });

  it('counts corrections that cancel out in the wins but not in the score', () => {
    // A lost two of its wins and won its one loss: 8–1 reads 7–2, as after one correction.
    // The records of B, C and D all moved, so there were three.
    const FLIPPED: Record<string, string> = {
      'r1 a-c': 'c',
      'winners 1 a-d': 'd',
      'winners 2 b-a': 'a',
    };
    const flip = <M extends { id: string; winnerId: string | null }>(match: M): M =>
      match.id in FLIPPED ? { ...match, winnerId: FLIPPED[match.id] } : match;
    const source = league('a', 'a', {
      ...scored('a', FROZEN, 0.95),
      regularMatches: REGULAR.map(flip),
      playoffMatches: playoffs('a').map(flip),
    });
    expect(wins(source)).toBe('7 Team A');
    expect(score(source)).toBe('under review');
  });

  it('names the new score when the season is worked out again', () => {
    expect(score(league('b', 'b', scored('b', [0.74, 0.6, 0.4, 0.1], 0.7)))).toBe('74.0 Team A');
  });

  it('has nothing to review with no score stored', () => {
    expect(score(league('a', 'b'))).toBeUndefined();
    expect(buildRecordBook(league('a', 'b')).isPowerScoreInReview).toBe(false);
  });
});

describe('the other stories after a corrected result', () => {
  it('prints the record the results hold beside a title they do not deny', () => {
    // One regular match turned round: A is still the champion.
    const regularMatches = [beats('b', 'a'), ...REGULAR.slice(1)];
    const { champions } = tell(league('a', 'a', { regularMatches }));
    expect(champions?.champions).toMatchObject([{ teamName: 'Team A', record: '7–2' }]);
  });

  it('prints no record beside a champion whose record is not known', () => {
    const regularMatches = [...REGULAR, beats('a', 'd', 3)];
    const { champions } = tell(league('a', 'a', { regularMatches }));
    expect(champions?.champions).toMatchObject([{ teamName: 'Team A', record: null }]);
  });

  /** A and E went up: A by 20 points, E by 5. */
  const risers = {
    seasonStats: [
      ...totals('a').map((stat) => ({ ...stat, powerScore: stat.teamId === 'a' ? 0.8 : null })),
      row('e', [6, 3], { powerScore: 0.45 }),
      spring('a', 8, { powerScore: 0.6 }),
      spring('e', 8, { powerScore: 0.4 }),
    ],
  };

  it('moves nobody up in the place of a gain that is not certain', () => {
    const names = (source: RecordBookSource) => tell(source).gains.map(({ team }) => team.teamName);
    expect(names(league('a', 'a', risers))).toEqual(['Team A', 'Team E']);
    expect(names(league('a', 'b', risers))).toEqual([]);
  });

  it('compares an uncertain gain as it would be printed', () => {
    // At most 60.0 to 70.0 for A, which is 9.999999999999998 before it is rounded.
    const seasonStats = [
      ...totals('a').map((stat) => ({ ...stat, powerScore: stat.teamId === 'a' ? 0.7 : null })),
      spring('a', 8, { powerScore: 0.6 }),
      ...['d', 'e', 'f'].flatMap((id) => [
        row(id, [6, 3], { powerScore: 0.5 }),
        spring(id, 8, { powerScore: 0.4 }),
      ]),
    ].filter(({ teamId, matchWins }) => teamId !== 'd' || matchWins > 0);
    const regularMatches = REGULAR.filter(({ team2Id }) => team2Id !== 'd');
    const playoffMatches = playoffs('b').filter(({ team2Id }) => team2Id !== 'd');
    const A = seasonStats.find(({ teamId, seasonId }) => teamId === 'a' && seasonId === 'fall');
    if (A) A.matchWins -= 1;
    expect(tell(league('a', 'b', { seasonStats, regularMatches, playoffMatches })).gains).toEqual(
      []
    );
  });

  it('keeps the gains when the corrected team has none to show', () => {
    const seasonStats = risers.seasonStats.map((stat) =>
      stat.teamId === 'a' && stat.seasonId === 'spring' ? { ...stat, powerScore: 0.9 } : stat
    );
    expect(tell(league('a', 'b', { seasonStats })).gains).toMatchObject([
      { team: { teamName: 'Team E' }, gain: 5 },
    ]);
  });

  /** Spring: 5 of 10 matches went to a third game. Fall: 9 of 15. */
  const close = {
    seasonStats: [
      ...totals('a').map((stat, index) => ({ ...stat, gameWins: [18, 12, 8, 1][index] })),
      spring('e', 10, { gameWins: 25 }),
    ],
  };

  it('counts no third games in a corrected season, and calls no share the highest', () => {
    expect(tell(league('a', 'a', close)).thirdGames?.text).toBe(
      'In Fall 2026, 9 of 15 matches went to a third game, the highest share on record.'
    );
    expect(tell(league('a', 'b', close)).thirdGames).toMatchObject({
      text: 'In Spring 2026, 5 of 10 matches went to a third game.',
      seasons: [{ seasonName: 'Spring 2026' }],
    });
  });
});

describe('a rivalry with a match that nobody won', () => {
  const meet = (count: number, winnerId: string | null, extra: Partial<RecordRegularMatch> = {}) =>
    Array.from({ length: count }, (_, index) => ({
      ...beats('a', 'b'),
      id: `${winnerId} ${index}`,
      winnerId,
      ...extra,
    }));
  const rivalry = (matches: RecordRegularMatch[]) =>
    tell(
      league('a', 'a', {
        // The two are level over the years, and those years are not the season on the page.
        seasonStats: [row('a', [0, 0]), row('b', [0, 0])],
        regularMatches: matches.map((match) => ({ ...match, seasonId: 'spring' })),
        playoffMatches: [],
      })
    ).rivalries?.pairs;
  const EVEN = [...meet(5, 'a'), ...meet(5, 'b')];

  it('tells a tie from a score that is missing', () => {
    expect(rivalry([...EVEN, ...meet(1, null, { isLevel: true })])).toMatchObject([
      { firstWins: 5, secondWins: 5, ties: 1 },
    ]);
    expect(rivalry([...EVEN, ...meet(1, null, { isLevel: false })])).toMatchObject([
      { firstWins: 5, secondWins: 5, ties: 0 },
    ]);
    expect(rivalry([...EVEN, ...meet(1, null)])).toMatchObject([{ ties: 0 }]);
  });

  it('needs ten decisions: a tie is not one', () => {
    expect(rivalry([...EVEN.slice(1), ...meet(3, null, { isLevel: true })])).toBeUndefined();
  });
});
