import { describe, expect, it } from 'vitest';

import type { RecordBookSource } from '../recordBook';
import { type LatestPlay, pickStakesSplit } from '../stakesSplit';

const TEAMS = { a: 'Harbor Hawks', b: 'Quarry Owls', c: 'Air', d: 'Fair Play' };
type Id = keyof typeof TEAMS;
const EVERYONE = new Set(Object.keys(TEAMS));

interface Series {
  pair: [Id, Id];
  /** Wins of each side. */
  regular: [number, number];
  playoffs: [number, number];
  season?: string;
  date?: string;
}

/** A Record Book read with only what the split uses. */
const book = (...all: Series[]): RecordBookSource => {
  let next = 0;
  const rows = ({ pair }: Series, wins: [number, number]) =>
    wins.flatMap((count, side) =>
      Array.from({ length: count }, (_, index) => ({
        id: `m${(next += 1)}`,
        // Both ways round: the side a team is listed on must not matter.
        team1Id: pair[index % 2],
        team2Id: pair[1 - (index % 2)],
        winnerId: pair[side],
      }))
    );
  return {
    seasons: ['old', 'now'].map((id, index) => ({
      id,
      name: id,
      startDate: `202${index}-01-01`,
      endDate: null,
      isActive: id === 'now',
      playoffsActive: false,
    })),
    teams: Object.entries(TEAMS).map(([id, name]) => ({ id, name })),
    brackets: [
      { id: 'old-bracket', seasonId: 'old' },
      { id: 'now-bracket', seasonId: 'now' },
    ],
    seasonStats: [],
    regularMatches: all.flatMap((series) =>
      rows(series, series.regular).map((row) => ({
        ...row,
        seasonId: series.season ?? 'old',
        date: series.date ?? '2020-02-01T00:00:00Z',
      }))
    ),
    playoffMatches: all.flatMap((series) =>
      rows(series, series.playoffs).map((row) => ({
        ...row,
        bracketId: 'old-bracket',
        round: 1,
        position: 1,
        matchType: 'winners',
      }))
    ),
  };
};

const HAWKS_OWLS: Series = { pair: ['a', 'b'], regular: [6, 4], playoffs: [1, 3] };

describe('pickStakesSplit', () => {
  it('tells a level series by its playoffs (6–4 and 1–3 is 7–7)', () => {
    const split = pickStakesSplit(book(HAWKS_OWLS), EVERYONE);
    expect(split).toMatchObject({
      headline: '7 wins each. Quarry Owls won 3 of the 4 playoff matches.',
      matches: 14,
      regularLeader: { team: { teamId: 'a' }, regular: 6, playoffs: 1 },
      playoffLeader: { team: { teamId: 'b' }, regular: 4, playoffs: 3 },
    });
  });

  it.each<[string, Partial<Series>, string]>([
    [
      'the regular-season side ahead',
      { regular: [8, 2], playoffs: [0, 3] },
      'Harbor Hawks won 8 of 13. Quarry Owls won all 3 playoff matches.',
    ],
    [
      'the playoff side ahead',
      { regular: [5, 4], playoffs: [0, 4] },
      'Quarry Owls won 8 of 13. Harbor Hawks won 5 of the 9 regular-season matches.',
    ],
  ])('names both sides with %s', (_name, wins, headline) => {
    expect(pickStakesSplit(book({ ...HAWKS_OWLS, ...wins }), EVERYONE)?.headline).toBe(headline);
  });

  it.each<[string, Partial<Series>]>([
    ['the same team leads both', { regular: [6, 4], playoffs: [3, 1] }],
    ['the playoffs are level', { regular: [6, 4], playoffs: [2, 2] }],
    ['the regular season is level', { regular: [5, 5], playoffs: [1, 3] }],
    ['only two playoff matches', { regular: [8, 4], playoffs: [0, 2] }],
    ['only one regular-season match', { regular: [1, 0], playoffs: [2, 7] }],
    ['under ten matches', { regular: [4, 2], playoffs: [0, 3] }],
  ])('has no story when %s', (_name, wins) => {
    expect(pickStakesSplit(book({ ...HAWKS_OWLS, ...wins }), EVERYONE)).toBeNull();
  });

  it('leaves out a team that does not play this season, and a match with no winner', () => {
    const source = book(HAWKS_OWLS);
    expect(pickStakesSplit(source, new Set(['a', 'c', 'd']))).toBeNull();
    const [tie] = source.regularMatches;
    source.regularMatches.push({ ...tie, id: 'tie', winnerId: null });
    expect(pickStakesSplit(source, EVERYONE)?.matches).toBe(14);
  });

  describe('a series with a tie in it', () => {
    /** Ties in the regular season, beside the wins. */
    const withTies = (wins: Partial<Series>, count = 1) => {
      const source = book({ ...HAWKS_OWLS, ...wins });
      const [match] = source.regularMatches;
      for (let index = 0; index < count; index += 1) {
        source.regularMatches.push({ ...match, id: `tie${index}`, winnerId: null });
      }
      return pickStakesSplit(source, EVERYONE);
    };

    // Said "won all 3 regular-season matches" about four of them.
    it('counts the tie in the words, and only decided matches for the story', () => {
      expect(withTies({ regular: [3, 0], playoffs: [0, 7] })).toMatchObject({
        headline:
          'Quarry Owls won 7 of 10 decided matches. Harbor Hawks won 3 and tied 1 of the 4 regular-season matches.',
        matches: 10,
        meetings: 11,
        ties: { regular: 1, playoffs: 0 },
      });
      // Nine decisions and a tie are ten meetings, and still no story.
      expect(withTies({ regular: [3, 0], playoffs: [0, 6] })).toBeNull();
    });

    it('says nothing of a tie in the part that the words leave out', () => {
      expect(withTies({ regular: [8, 2], playoffs: [0, 3] }, 2)).toMatchObject({
        headline:
          'Harbor Hawks won 8 of 13 decided matches. Quarry Owls won all 3 playoff matches.',
        meetings: 15,
      });
    });
  });

  it('leads with the pair that met last, unless the published headline names another', () => {
    const recent: Series = {
      pair: ['c', 'd'],
      regular: [7, 4],
      playoffs: [0, 3],
      season: 'now',
      date: '2021-02-01T00:00:00Z',
    };
    const source = book(HAWKS_OWLS, recent);
    const leader = (headline?: string) =>
      pickStakesSplit(source, EVERYONE, headline)?.regularLeader.team.teamName;
    expect(leader()).toBe('Air');
    expect(leader('Quarry Owls take the night')).toBe('Harbor Hawks');
    // Neither team: the usual order again.
    expect(leader('A quiet week')).toBe('Air');
  });

  describe('the newest finished part of the season', () => {
    const WEEK: LatestPlay = {
      kind: 'week',
      seasonId: 'now',
      week: 5,
      weekStart: new Date('2021-02-01T05:00:00Z'),
      weekEnd: new Date('2021-02-08T05:00:00Z'),
      today: '2021-02-08',
    };
    const AIR_FAIR: Series = {
      pair: ['c', 'd'],
      regular: [7, 4],
      playoffs: [0, 3],
      season: 'now',
      date: '2021-02-05T00:00:00Z',
    };
    const NAMED = 'Quarry Owls take the night';
    const pick = (source: RecordBookSource, latest: LatestPlay | null) => {
      const split = pickStakesSplit(source, EVERYONE, NAMED, latest);
      return [split?.regularLeader.team.teamName, split?.meeting];
    };

    it('leads with a pair that met in it, before an older series of a team in the headline', () => {
      const source = book(HAWKS_OWLS, AIR_FAIR);
      expect(pick(source, WEEK)).toEqual(['Air', { kind: 'week', week: 5 }]);
      // Nobody met in that week: the older series, and it says that it is old.
      const later = {
        ...WEEK,
        week: 6,
        weekStart: WEEK.weekEnd,
        weekEnd: new Date('2021-02-15T05:00:00Z'),
        today: '2021-02-15',
      };
      expect(pick(source, later)).toEqual([
        'Harbor Hawks',
        { kind: 'archive', lastMet: { playoffSeason: 'old' } },
      ]);
    });

    // A second night in one week: 7 PM on February 4 in the league is that night.
    it('does not count tonight, also when an earlier night of the week is over', () => {
      const tonight = pick(book(AIR_FAIR), { ...WEEK, today: '2021-02-04' });
      expect(tonight[1]).toEqual({ kind: 'archive', lastMet: { date: AIR_FAIR.date } });
      const tomorrow = pick(book(AIR_FAIR), { ...WEEK, today: '2021-02-05' });
      expect(tomorrow[1]).toEqual({ kind: 'week', week: 5 });
    });

    it('lets the headline choose between two pairs that both met in it', () => {
      const both = book({ ...HAWKS_OWLS, season: 'now', date: '2021-02-04T00:00:00Z' }, AIR_FAIR);
      expect(pick(both, WEEK)[0]).toBe('Harbor Hawks');
    });

    it('counts a tie as a meeting, but not the same days of another season', () => {
      const source = book(HAWKS_OWLS, { ...AIR_FAIR, season: 'old' });
      expect(pick(source, WEEK)[0]).toBe('Harbor Hawks');
      source.regularMatches.push({
        id: 'tie',
        seasonId: 'now',
        date: '2021-02-05T01:00:00Z',
        team1Id: 'd',
        team2Id: 'c',
        winnerId: null,
      });
      expect(pick(source, WEEK)).toEqual(['Air', { kind: 'week', week: 5 }]);
    });

    it('dates the last meeting by a tie too, and counts it as a match to see', () => {
      const source = book(AIR_FAIR);
      const [last] = source.regularMatches;
      source.regularMatches.push({
        ...last,
        id: 'tie',
        date: '2021-03-05T00:00:00Z',
        winnerId: null,
      });
      expect(pickStakesSplit(source, EVERYONE)).toMatchObject({
        headline: '7 wins each. Fair Play won all 3 playoff matches.',
        matches: 14,
        meetings: 15,
        meeting: { kind: 'archive', lastMet: { date: '2021-03-05T00:00:00Z' } },
      });
    });

    it("reads this season's bracket while the playoffs run", () => {
      const source = book(HAWKS_OWLS, { ...AIR_FAIR, season: 'old' });
      const playoffs: LatestPlay = { kind: 'playoffs', seasonId: 'now' };
      expect(pick(source, playoffs)[0]).toBe('Harbor Hawks');
      source.playoffMatches.push({
        ...source.playoffMatches[0],
        id: 'now',
        bracketId: 'now-bracket',
        team1Id: 'd',
        team2Id: 'c',
        winnerId: 'd',
      });
      expect(pick(source, playoffs)).toEqual(['Air', { kind: 'playoffs' }]);
    });

    it('dates an older story by its last regular match, or by the later playoffs', () => {
      expect(pick(book(AIR_FAIR), null)[1]).toEqual({
        kind: 'archive',
        lastMet: { date: '2021-02-05T00:00:00Z' },
      });
      expect(pick(book({ ...AIR_FAIR, season: 'old' }), null)[1]).toEqual({
        kind: 'archive',
        lastMet: { playoffSeason: 'old' },
      });
    });

    const DAY = '2021-02-05T00:00:00Z';
    it.each([
      ['the playoffs, when no regular match has a date', null, null, 'old', 'old playoffs'],
      ['the day, when it is after the playoffs', null, DAY, 'old', DAY],
      ['nothing, when a playoff match has no season', 'now', DAY, null, undefined],
    ])('names %s', (_name, seasonId, date, bracketSeason, named) => {
      const source = book(AIR_FAIR);
      source.regularMatches = source.regularMatches.map((row) => ({ ...row, seasonId, date }));
      source.brackets = [{ id: 'old-bracket', seasonId: bracketSeason }];
      const meeting = pickStakesSplit(source, EVERYONE)?.meeting;
      const lastMet = meeting?.kind === 'archive' ? meeting.lastMet : null;
      expect(lastMet?.playoffSeason ? `${lastMet.playoffSeason} playoffs` : lastMet?.date).toBe(
        named
      );
    });
  });

  it('matches whole names in the headline, not pieces of words', () => {
    const recent: Series = { ...HAWKS_OWLS, season: 'now' };
    const source = book(recent, { pair: ['c', 'd'], regular: [7, 4], playoffs: [0, 3] });
    const leader = (headline: string) =>
      pickStakesSplit(source, EVERYONE, headline)?.regularLeader.team.teamName;
    expect(leader('A fair result')).toBe('Harbor Hawks');
    expect(leader('Air! What a night.')).toBe('Air');
  });
});
