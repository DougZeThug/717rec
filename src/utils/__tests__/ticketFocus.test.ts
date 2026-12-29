import { describe, expect, it } from 'vitest';

import type { Match } from '@/types';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';

import { NO_FOCUS, pickTicketFocus } from '../ticketFocus';

// Thursday 17 Dec 2026, 7:45 PM league time (EST): already Friday in UTC.
const NIGHT = new Date('2026-12-18T00:45:00.000Z');
const DAY_BEFORE = new Date('2026-12-17T00:45:00.000Z');

/** A match that starts at `hour` PM, league time, on that Thursday. */
const game = (id: string, hour: number, overrides: Partial<Match> = {}) =>
  ({
    id,
    date: new Date(Date.parse('2026-12-17T17:00:00.000Z') + hour * 3_600_000).toISOString(),
    iscompleted: false,
    ...overrides,
  }) as Match;

const started: LiveProgress = { isDecided: false, gameWins: {} };
const decided: LiveProgress = { isDecided: true, gameWins: { a: 2 } };

const focusOf = (
  matches: Match[],
  live: Record<string, LiveProgress> = {},
  { isLiveKnown = true, now = NIGHT } = {}
) => pickTicketFocus({ matches, liveProgress: new Map(Object.entries(live)), isLiveKnown, now });

const upNext = (id: string) => ({ primaryId: id, upNextId: id, conflictIds: [] });
const FOUR = [game('a', 6), game('b', 7), game('c', 8), game('d', 9)];

describe('pickTicketFocus', () => {
  it('promotes nothing before the night', () => {
    expect(focusOf(FOUR, {}, { now: DAY_BEFORE })).toEqual(NO_FOCUS);
  });

  it('reads the night in league time, on both sides of midnight', () => {
    const at = (iso: string) => focusOf([game('a', 7)], {}, { now: new Date(iso) }).primaryId;
    expect(at('2026-12-17T04:59:00.000Z')).toBeNull();
    expect(at('2026-12-17T05:01:00.000Z')).toBe('a');
  });

  it('promotes the first match that needs a score, with four makeups on the night', () => {
    expect(focusOf(FOUR)).toEqual(upNext('a'));
    expect(focusOf([game('a', 6, { iscompleted: true }), ...FOUR.slice(1)])).toEqual(upNext('b'));
  });

  it('passes over a match that waits for an admin, and moves on when both do', () => {
    expect(focusOf(FOUR, { a: decided })).toEqual(upNext('b'));
    expect(focusOf(FOUR.slice(0, 2), { a: decided, b: decided })).toEqual(NO_FOCUS);
  });

  it('puts a match in play before the clock', () => {
    expect(focusOf(FOUR, { c: started })).toEqual({ ...NO_FOCUS, primaryId: 'c' });
    expect(focusOf(FOUR, { c: started }, { now: DAY_BEFORE }).primaryId).toBe('c');
  });

  // The 7:00 match, at 11:00 AM on Friday: 16 hours. Then the 8:00 match is next.
  it.each([
    ['one minute before', '2026-12-18T15:59:00.000Z', 'b'],
    ['at', '2026-12-18T16:00:00.000Z', 'c'],
    ['one minute after', '2026-12-18T16:01:00.000Z', 'c'],
  ])('passes over an unscored match from 16 hours on: %s', (_name, now, next) => {
    expect(focusOf(FOUR.slice(1), {}, { now: new Date(now) })).toEqual(upNext(next));
  });

  it('names no next match when every score is owed', () => {
    const now = new Date('2026-12-24T17:00:00.000Z');
    expect(focusOf(FOUR, {}, { now })).toEqual(NO_FOCUS);
    // A game that is still being scored is a fact, not a guess from the clock.
    expect(focusOf(FOUR, { c: started }, { now }).primaryId).toBe('c');
  });

  it('asks when two matches are in play', () => {
    expect(focusOf(FOUR, { b: started, d: started })).toEqual({
      ...NO_FOCUS,
      conflictIds: ['b', 'd'],
    });
  });

  it('names no next match while the live scores are unknown', () => {
    expect(focusOf(FOUR, {}, { isLiveKnown: false })).toEqual(NO_FOCUS);
    // The last good read still says which match was in play.
    expect(focusOf(FOUR, { b: started }, { isLiveKnown: false }).primaryId).toBe('b');
  });

  it('never promotes a match that is called off or final, or one with no date', () => {
    const calledOff = [
      game('a', 6, { status: 'postponed' }),
      game('b', 7, { status: 'canceled' }),
      game('c', 8, { iscompleted: true }),
    ];
    expect(focusOf(calledOff, { a: started })).toEqual(NO_FOCUS);
    expect(focusOf([game('a', 6, { date: undefined })])).toEqual(NO_FOCUS);
  });
});
