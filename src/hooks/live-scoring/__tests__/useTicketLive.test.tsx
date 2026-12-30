import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

const mocks = vi.hoisted(() => ({
  progress: new Map<string, unknown>(),
  failed: false,
  isKnown: true,
  progressIds: [] as string[],
  finalIds: [] as string[],
}));

vi.mock('../useLiveProgress', () => ({
  useLiveProgressCheck: (ids: string[]) => {
    mocks.progressIds = ids;
    return {
      liveProgress: mocks.progress,
      failedCheck: mocks.failed ? { retry: vi.fn(), isRetrying: false } : null,
      isKnown: mocks.isKnown && !mocks.failed,
      checkedIds: new Set(mocks.isKnown && !mocks.failed ? ids : []),
    };
  },
}));
vi.mock('../useLiveScoredMatchIds', () => ({
  useLiveScoredMatchIds: (ids: string[]) => {
    mocks.finalIds = ids;
    return { liveScoredIds: new Set(ids), isLoading: false };
  },
}));

import { useTicketLive } from '../useTicketLive';

const TONIGHT = '2026-12-18T00:00:00.000Z'; // Thursday 7 PM in the league's zone.
const NEXT_WEEK = '2026-12-25T00:00:00.000Z';

const match = (id: string, overrides: Partial<Match> = {}) =>
  ({ id, team1Id: 'a', team2Id: 'b', date: TONIGHT, iscompleted: false, ...overrides }) as Match;
const started = { isDecided: false, gameWins: {} };
const read = (matches: Match[], overdue?: Match[]) =>
  renderHook(() => useTicketLive(matches, overdue)).result.current;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T00:45:00.000Z'));
  mocks.progress = new Map();
  mocks.failed = false;
  mocks.isKnown = true;
});
afterEach(() => vi.useRealTimers());

describe('useTicketLive', () => {
  it('asks for nothing and marks nothing on an empty night', () => {
    const night = read([]);
    expect(mocks.progressIds).toEqual([]);
    expect(night).toMatchObject({
      failedCheck: null,
      leadReportId: null,
      focus: { primaryId: null, upNextId: null, conflictIds: [] },
    });
  });

  it('names the first match to play tonight, which is not in play yet', () => {
    const night = read([match('m1'), match('m2')]);
    expect(night.focus).toMatchObject({ primaryId: 'm1', upNextId: 'm1' });
  });

  it('puts a live match first, whatever its time', () => {
    mocks.progress = new Map([['m2', started]]);
    const night = read([match('m1'), match('m2')]);
    expect(night.focus).toMatchObject({ primaryId: 'm2', upNextId: null });
  });

  it('asks which one when two are live', () => {
    mocks.progress = new Map([
      ['m1', started],
      ['m2', started],
    ]);
    const night = read([match('m1'), match('m2')]);
    expect(night.focus).toMatchObject({ primaryId: null, conflictIds: ['m1', 'm2'] });
  });

  // At 11:00 AM on Friday the 7:00 match is 16 hours old, and the 8:30 one is not.
  describe('a match of the night that is owed a score', () => {
    const early = match('early');
    const late = match('late', { date: '2026-12-18T01:30:00.000Z' });
    const lastWeek = match('old', { date: '2026-12-11T00:00:00.000Z' });
    beforeEach(() => void vi.setSystemTime(new Date('2026-12-18T16:00:00.000Z')));

    it('comes first while it is being scored', () => {
      mocks.progress = new Map([['early', started]]);
      const night = read([late], [lastWeek, early]);
      expect(night.focus).toMatchObject({ primaryId: 'early', upNextId: null });
    });

    it('is part of the question when both are being scored', () => {
      mocks.progress = new Map([
        ['early', started],
        ['late', started],
      ]);
      expect(read([late], [early]).focus.conflictIds).toEqual(['early', 'late']);
    });

    it('asks nothing when only owed matches are left: play is over', () => {
      mocks.progress = new Map([
        ['early', started],
        ['late', started],
      ]);
      const night = read([], [early, late]);
      expect(night.focus).toEqual({ primaryId: null, upNextId: null, conflictIds: [] });
    });

    it('is never next, and a match left open last week does not hold tonight back', () => {
      mocks.progress = new Map([['old', started]]);
      expect(read([late], [lastWeek, early]).focus).toMatchObject({
        primaryId: 'late',
        upNextId: 'late',
      });
    });
  });

  describe('the report that gets the colour', () => {
    const owed = match('owed', { date: '2026-12-11T00:00:00.000Z' });
    it('is the only owed one, when no match of the night comes first', () => {
      expect(read([], [owed]).leadReportId).toBe('owed');
      expect(read([match('m1', { date: NEXT_WEEK })], [owed]).leadReportId).toBe('owed');
      expect(read([match('m1')], [owed]).leadReportId).toBeNull();
    });

    it('is none while a match is in play, with two owed, or before the answer', () => {
      mocks.progress = new Map([['m1', started]]);
      expect(read([match('m1')], [owed]).leadReportId).toBeNull();
      mocks.progress = new Map();
      expect(read([], [owed, { ...owed, id: 'owed-2' }]).leadReportId).toBeNull();
      mocks.isKnown = false;
      expect(read([], [owed]).leadReportId).toBeNull();
    });
  });

  it('promotes nothing on a night to come, and does not worry about a failed check', () => {
    expect(read([match('m1', { date: NEXT_WEEK })]).focus.primaryId).toBeNull();
    mocks.failed = true;
    expect(read([match('m1', { date: NEXT_WEEK })]).failedCheck).toBeNull();
  });

  it('withholds the next match while live scores are unknown, and says the check failed', () => {
    mocks.failed = true;
    const night = read([match('m1'), match('m2')]);
    expect(night.focus).toMatchObject({ primaryId: null, upNextId: null });
    expect(night.failedCheck).not.toBeNull();
  });

  it('keeps a failed check quiet when every match is final', () => {
    mocks.failed = true;
    expect(read([match('m1', { iscompleted: true })]).failedCheck).toBeNull();
  });

  it('looks for recorded games of final matches only, and reads overdue matches too', () => {
    const night = read(
      [match('done', { iscompleted: true }), match('open')],
      [match('old', { date: '2026-12-11T00:00:00.000Z' })]
    );
    expect(mocks.finalIds).toEqual(['done']);
    expect(mocks.progressIds).toEqual(['open', 'old']);
    expect([...night.liveScoredIds]).toEqual(['done']);
    // An overdue match is never the night's next match.
    expect(night.focus.upNextId).toBe('open');
  });
});
