import { describe, expect, it } from 'vitest';

import { buildOffseasonStories } from '../offseasonStories';
import {
  buildRecordBook,
  type RecordBookSource,
  type RecordPlayoffMatch,
  type RecordSeasonStat,
} from '../recordBook';
import { verifiedStats } from '../verifiedTitles';

const TODAY = '2026-12-29';
const season = (id: string, name: string, startDate: string, rest = {}) => ({
  id,
  name,
  startDate,
  endDate: null,
  isActive: false,
  playoffsActive: false,
  ...rest,
});
const stat = (
  teamId: string,
  seasonId: string,
  divisionName: string,
  [matchWins, matchLosses]: [number, number],
  champion = false
): RecordSeasonStat => ({
  teamId,
  seasonId,
  divisionName,
  champion,
  powerScore: null,
  matchWins,
  matchLosses,
  gameWins: 0,
  gameLosses: 0,
});

/** 'hawks owls finals 2': the winner first. */
const playoff = (text: string, bracketId = 'fall-main'): RecordPlayoffMatch => {
  const [winnerId, loserId, matchType, round] = text.split(' ');
  return {
    id: `${bracketId} ${text}`,
    bracketId,
    round: Number(round),
    position: 1,
    matchType,
    team1Id: winnerId,
    team2Id: loserId,
    winnerId,
  };
};

const ROAD = [
  'hawks crew winners 1',
  'owls hawks winners 2',
  'hawks crew losers 2',
  'hawks owls finals 1',
];
const RESET_WON = 'hawks owls finals 2';
const RESET_LOST = 'owls hawks finals 2';

/**
 * Harbor Hawks: a title in Spring that nothing denies, and a Fall title through
 * a bracket reset. The stored Fall record is frozen at 5–1 (one regular win).
 */
const book = (
  deciding: string,
  {
    stats = {},
    drop = [],
    format = 'Double Elimination',
    fall = {},
  }: {
    stats?: Partial<RecordSeasonStat>;
    drop?: string[];
    format?: string;
    fall?: object;
  } = {}
): RecordBookSource => ({
  seasons: [
    season('spring', 'Spring 2026', '2026-03-05'),
    season('fall', 'Fall 2026', '2026-09-03', fall),
  ],
  teams: [
    { id: 'hawks', name: 'Harbor Hawks' },
    { id: 'owls', name: 'Quarry Owls' },
    { id: 'crew', name: 'Ridge Crew' },
    { id: 'foxes', name: 'Mill Foxes' },
  ],
  seasonStats: [
    stat('hawks', 'spring', 'Competitive', [9, 1], true),
    { ...stat('hawks', 'fall', 'Competitive', [5, 1], true), ...stats },
    stat('owls', 'fall', 'Competitive', [4, 2]),
    stat('foxes', 'fall', 'Recreational', [6, 0], true),
  ],
  regularMatches: [
    {
      id: 'r1',
      seasonId: 'fall',
      date: '2026-09-10T23:00:00Z',
      team1Id: 'hawks',
      team2Id: 'crew',
      winnerId: 'hawks',
    },
  ],
  playoffMatches: [...ROAD, deciding]
    .filter((text) => !drop.includes(text))
    .map((text) => playoff(text)),
  brackets: [{ id: 'fall-main', seasonId: 'fall', format }],
});

const deniedIn = (source: RecordBookSource) =>
  verifiedStats(source).doubted.map(({ teamId, seasonId }) => `${teamId} ${seasonId}`);
const tell = (source: RecordBookSource) => {
  const stories = buildOffseasonStories(source, TODAY);
  if (!stories) throw new Error('no stories');
  return stories;
};

describe('verifiedStats', () => {
  it('leaves a title that the results hold', () => {
    const source = book(RESET_WON);
    expect(deniedIn(source)).toEqual([]);
    expect(verifiedStats(source).stats).toEqual(source.seasonStats);
  });

  it('takes away a title whose deciding final was corrected to a loss, and changes no source row', () => {
    const source = book(RESET_LOST);
    const before = structuredClone(source);
    expect(deniedIn(source)).toEqual(['hawks fall']);
    // Nobody else becomes champion.
    expect(
      verifiedStats(source).stats.filter((row) => row.champion && row.seasonId === 'fall')
    ).toEqual([expect.objectContaining({ teamId: 'foxes' })]);
    expect(source).toEqual(before);
  });

  it('denies it too when the stored record was corrected and the flag was not', () => {
    expect(deniedIn(book(RESET_LOST, { stats: { matchWins: 4, matchLosses: 2 } }))).toEqual([
      'hawks fall',
    ]);
  });

  it.each([
    ['the deciding final is not stored', book(RESET_WON, { drop: [RESET_WON] })],
    ['no playoff match is stored', { ...book(RESET_LOST), playoffMatches: [] }],
    [
      'one loss is all that is stored',
      book(RESET_LOST, { drop: ['owls hawks winners 2'], stats: { matchWins: 6 } }),
    ],
    ['the finals half is a third-place match', book(RESET_LOST, { format: 'Single Elimination' })],
    ['the playoffs are still open', book(RESET_LOST, { fall: { playoffsActive: true } })],
  ])('is no contradiction when %s', (_name, source) => {
    expect(deniedIn(source)).toEqual([]);
  });

  it('comes back by itself when the final is corrected again', () => {
    expect(deniedIn(book(RESET_LOST))).toEqual(['hawks fall']);
    expect(deniedIn(book(RESET_WON))).toEqual([]);
  });

  it('believes a newer read that denies a title', () => {
    const { doubted } = verifiedStats(book(RESET_WON), [{ teamId: 'hawks', seasonId: 'fall' }]);
    expect(doubted).toHaveLength(1);
  });
});

describe('the headlines, with the last title denied', () => {
  it('names the champion while the results hold the title', () => {
    const { titleRace, champions } = tell(book(RESET_WON));
    expect(titleRace?.headline).toBe('Who can stop Harbor Hawks?');
    expect(titleRace?.summary).toBe('2 of 2 Competitive titles.');
    expect(champions?.headline).toBe('Two ways to win it.');
    expect(champions?.underReview).toEqual([]);
  });

  it('claims the title nowhere, keeps the older one and shows the gap', () => {
    const { titleRace, champions } = tell(book(RESET_LOST));
    expect(titleRace).toMatchObject({
      headline: 'The race for the top title',
      summary: 'The last 2 Competitive seasons. One result is under review.',
      breakers: null,
    });
    expect(titleRace?.titles.map(({ seasonName, team }) => [seasonName, team?.teamName])).toEqual([
      ['Spring 2026', 'Harbor Hawks'],
      ['Fall 2026', undefined],
    ]);
    expect(champions?.champions.map(({ teamName }) => teamName)).toEqual(['Mill Foxes']);
    expect(champions?.headline).toBe('Fall 2026 champions');
    expect(champions?.underReview).toEqual([
      { teamId: 'hawks', label: 'Competitive result under review' },
    ]);
    expect(JSON.stringify(champions)).not.toContain('Harbor Hawks');
  });

  it('names no title leader in the Record Book while the title in doubt decides it', () => {
    const { titles, isTitlesInReview } = buildRecordBook(book(RESET_WON));
    expect(titles).toMatchObject({ value: 2, holders: [{ teamName: 'Harbor Hawks' }] });
    expect(isTitlesInReview).toBe(false);
    // The Hawks and the Foxes have one title each now, and the Hawks can still have two.
    expect(buildRecordBook(book(RESET_LOST))).toMatchObject({
      titles: null,
      isTitlesInReview: true,
    });
  });

  it('keeps a leader that no other team can reach, with the titles that are sure', () => {
    const source = book(RESET_LOST);
    const old = ['one', 'two'].map((id) => stat('hawks', id, 'Competitive', [9, 1], true));
    const longer = {
      ...source,
      seasons: [
        season('one', 'Spring 2025', '2025-03-05'),
        season('two', 'Fall 2025', '2025-09-04'),
        ...source.seasons,
      ],
      seasonStats: [...old, ...source.seasonStats],
    };
    const { titles, isTitlesInReview } = buildRecordBook(longer);
    // They lead in any case. The title in doubt can still be their fourth.
    expect(titles).toMatchObject({
      value: 3,
      mostValue: 4,
      holders: [{ teamName: 'Harbor Hawks' }],
    });
    expect(isTitlesInReview).toBe(false);
  });

  it('gives the winner of the final no second title for a season it already has', () => {
    // The Owls are stored as champions of Fall too, so the lost final adds nothing to them.
    const source = book(RESET_LOST);
    const crew = ['one', 'two'].map((id) => stat('crew', id, 'Competitive', [9, 1], true));
    const { titles, isTitlesInReview } = buildRecordBook({
      ...source,
      seasons: [
        season('one', 'Spring 2025', '2025-03-05'),
        season('two', 'Fall 2025', '2025-09-04'),
        ...source.seasons,
      ],
      seasonStats: [
        ...crew,
        ...source.seasonStats
          .filter(({ seasonId }) => seasonId === 'fall')
          .map((row) => (row.teamId === 'owls' ? { ...row, champion: true } : row)),
      ],
    });
    expect(isTitlesInReview).toBe(false);
    expect(titles).toMatchObject({ value: 2, holders: [{ teamName: 'Ridge Crew' }] });
    expect(titles?.mostValue).toBeUndefined();
  });

  it('counts an older denied title for nobody, with the last one verified', () => {
    // The same results one season earlier, and a new title after them.
    const source = book(RESET_LOST);
    const later = {
      ...source,
      seasons: [...source.seasons, season('winter', 'Winter 2026', '2026-11-05')],
      seasonStats: [...source.seasonStats, stat('hawks', 'winter', 'Competitive', [7, 0], true)],
    };
    const { titleRace, champions } = tell(later);
    expect(titleRace?.headline).toBe('Who can stop Harbor Hawks?');
    expect(titleRace?.summary).toBe('2 of 2 Competitive titles. One result is under review.');
    // "Kept" needs the title of the season before.
    expect(champions?.champions[0].note).toBe('2nd title on record');
    expect(titleRace?.titles.map(({ team }) => team?.teamId)).toEqual([
      'hawks',
      undefined,
      'hawks',
    ]);
  });

  it('draws no race from gaps alone', () => {
    const source = book(RESET_LOST);
    const alone = { ...source, seasonStats: source.seasonStats.slice(1) };
    expect(tell(alone).titleRace).toBeNull();
  });
});

describe('all-time meetings with one match in both tables', () => {
  /** A match list as the service returns it: each match once. */
  const meet = (count: number, winnerId: string | null, prefix: string) =>
    Array.from({ length: count }, (_, index) => ({
      id: `${prefix}${index}`,
      seasonId: 'fall',
      // One night: a rematch is a match of its own.
      date: '2026-09-10T23:00:00Z',
      team1Id: 'hawks',
      team2Id: 'owls',
      winnerId,
    }));
  const lost = Array.from({ length: 7 }, (_, index) => ({
    ...playoff(`owls hawks losers ${index}`, 'other'),
  }));
  const rivalries = (regular: ReturnType<typeof meet>) =>
    tell({
      ...book(RESET_WON),
      seasonStats: [
        stat('hawks', 'fall', 'Competitive', [3, 7]),
        stat('owls', 'fall', 'Competitive', [7, 3]),
      ],
      regularMatches: regular,
      playoffMatches: lost,
    }).rivalries;

  it('counts ten decisions beside a tie, and none from nine', () => {
    expect(rivalries([...meet(3, 'hawks', 'w'), ...meet(1, null, 't')])?.pairs).toMatchObject([
      { firstWins: 7, secondWins: 3 },
    ]);
    expect(rivalries(meet(2, 'hawks', 'w'))).toBeNull();
  });
});
