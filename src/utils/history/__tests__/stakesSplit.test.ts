import { describe, expect, it } from 'vitest';

import type { RecordBookSource } from '../recordBook';
import { pickStakesSplit } from '../stakesSplit';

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

  it('matches whole names in the headline, not pieces of words', () => {
    const recent: Series = { ...HAWKS_OWLS, season: 'now' };
    const source = book(recent, { pair: ['c', 'd'], regular: [7, 4], playoffs: [0, 3] });
    const leader = (headline: string) =>
      pickStakesSplit(source, EVERYONE, headline)?.regularLeader.team.teamName;
    expect(leader('A fair result')).toBe('Harbor Hawks');
    expect(leader('Air! What a night.')).toBe('Air');
  });
});
