import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const book = vi.fn();
const recap = vi.fn();
const pick = vi.fn();
vi.mock('@/hooks/history/useRecordBookSource', () => ({ useRecordBookSource: () => book() }));
vi.mock('@/hooks/useRecapEditions', () => ({ usePublishedRecapEdition: () => recap() }));
vi.mock('@/utils/history/stakesSplit', () => ({
  pickStakesSplit: (...args: unknown[]) => pick(...args),
}));

import { useInsightsLead } from '../useInsightsLead';

const source = {
  seasons: [
    { id: 'old', isActive: false, playoffsActive: false },
    { id: 'now', startDate: '2027-01-07', isActive: false, playoffsActive: true },
  ],
  brackets: [
    { id: 'old-bracket', seasonId: 'old' },
    { id: 'now-bracket', seasonId: 'now' },
  ],
  // Thursdays, 8 PM in the league: already Friday in UTC. The last one is tonight's.
  regularMatches: [
    { seasonId: 'now', date: '2027-01-08T01:00:00Z' },
    { seasonId: 'now', date: '2027-01-15T01:00:00Z' },
    { seasonId: 'now', date: null },
    { seasonId: 'old', date: '2027-01-20T01:00:00Z' },
    { seasonId: 'now', date: '2027-01-22T01:00:00Z' },
  ],
  playoffMatches: [
    { bracketId: 'old-bracket', winnerId: 'a' },
    { bracketId: 'now-bracket', winnerId: null },
  ],
};
/** Midnight to midnight in the league, from the night of January 14. */
const WEEK_2 = {
  kind: 'week',
  seasonId: 'now',
  week: 2,
  weekStart: new Date('2027-01-14T05:00:00Z'),
  weekEnd: new Date('2027-01-21T05:00:00Z'),
  today: '2027-01-21',
};
const done = (data: unknown) => ({
  data,
  isLoading: false,
  failureCount: 0,
  errorUpdateCount: 0,
});
const edition = (seasonId: string) =>
  done({ facts: { seasonId }, version: { headline: 'Owls take it' } });
const IDS = ['a', 'b'];
const run = () => renderHook(() => useInsightsLead(IDS)).result.current;

beforeEach(() => {
  // 8:30 PM on Thursday, January 21, in the league.
  vi.useFakeTimers({ now: new Date('2027-01-22T01:30:00Z'), toFake: ['Date'] });
  pick.mockReturnValue('the split');
  book.mockReturnValue(done(source));
  recap.mockReturnValue(edition('now'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useInsightsLead', () => {
  it("passes this season's teams and its published headline, also in the playoffs", () => {
    expect(run()).toEqual({ split: 'the split', totalMatches: 0, isLoading: false });
    expect(pick).toHaveBeenCalledWith(source, new Set(IDS), 'Owls take it', WEEK_2);
  });

  it('counts a tie once, a regular decision and a playoff result, excluding byes and past seasons', () => {
    const tie = { id: 'tie', seasonId: 'now', team1Id: 'a', team2Id: 'b', winnerId: null };
    const win = { ...tie, id: 'win', winnerId: 'b' };
    book.mockReturnValue(
      done({
        ...source,
        regularMatches: [
          tie,
          tie,
          win,
          { ...win, id: 'past', seasonId: 'old' },
          { ...win, id: 'bye', team1Id: null },
        ],
        playoffMatches: [
          { ...win, bracketId: 'now-bracket' },
          { ...win, bracketId: 'old-bracket' },
          { ...win, team1Id: null, bracketId: 'now-bracket' },
        ],
      })
    );
    expect(run().totalMatches).toBe(3);
  });

  it('counts tonight from tomorrow', () => {
    vi.setSystemTime(new Date('2027-01-22T14:00:00Z'));
    run();
    expect(pick.mock.lastCall?.[3]).toMatchObject({ week: 3 });
  });

  it('reads the open playoffs once they have a result', () => {
    const played = { bracketId: 'now-bracket', team1Id: 'a', team2Id: 'b', winnerId: 'b' };
    book.mockReturnValue(done({ ...source, playoffMatches: [...source.playoffMatches, played] }));
    run();
    expect(pick.mock.lastCall?.[3]).toEqual({ kind: 'playoffs', seasonId: 'now' });
  });

  it('keeps the last week while the open bracket has only byes', () => {
    const bye = { bracketId: 'now-bracket', team1Id: 'a', team2Id: null, winnerId: 'a' };
    book.mockReturnValue(done({ ...source, playoffMatches: [...source.playoffMatches, bye] }));
    run();
    expect(pick.mock.lastCall?.[3]).toEqual(WEEK_2);
  });

  it('has no newest week before the first result, or with no season running', () => {
    book.mockReturnValue(done({ ...source, regularMatches: [] }));
    run();
    expect(pick.mock.lastCall?.[3]).toBeNull();
    book.mockReturnValue(done({ ...source, seasons: [source.seasons[0]] }));
    run();
    expect(pick.mock.lastCall?.[3]).toBeNull();
  });

  it("does not use last season's headline", () => {
    recap.mockReturnValue(edition('old'));
    run();
    expect(pick).toHaveBeenCalledWith(source, new Set(IDS), null, WEEK_2);
  });

  it('holds the page for the first try only', () => {
    const loading = { data: undefined, isLoading: true, failureCount: 0, errorUpdateCount: 0 };
    book.mockReturnValue(loading);
    expect(run()).toEqual({ split: null, totalMatches: null, isLoading: true });
    book.mockReturnValue({ ...loading, failureCount: 1 });
    expect(run()).toEqual({ split: null, totalMatches: null, isLoading: false });
    // It failed before, and the reader came back to the tab: a new first try.
    book.mockReturnValue({ ...loading, errorUpdateCount: 1 });
    expect(run()).toEqual({ split: null, totalMatches: null, isLoading: false });
  });

  it('still has a story when the published recap did not load', () => {
    recap.mockReturnValue({ data: undefined, isLoading: true, failureCount: 1 });
    expect(run()).toEqual({ split: 'the split', totalMatches: 0, isLoading: false });
  });
});
