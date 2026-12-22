import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

import { useScheduleSeason } from '../useScheduleSeason';

const mockPhase = vi.hoisted(() => vi.fn());

vi.mock('../useSeasonPhase', () => ({ useSeasonPhase: () => mockPhase() }));

type Input = Parameters<typeof useScheduleSeason>[0];

const NOV_12 = '2026-11-12';
const NOV_19 = '2026-11-19';
const TODAY = '2026-12-22';
const JAN_7 = '2027-01-07';

const SEASON = { phase: 'season', activeStart: NOV_12, nextStart: null, isLoading: false };
const BETWEEN = { phase: 'between', activeStart: null, nextStart: JAN_7, isLoading: false };
const PLAYOFFS = { ...BETWEEN, phase: 'playoffs' };
const UNKNOWN = { ...BETWEEN, phase: 'unknown' };

const someMatches = [{ id: 'm1' }] as Match[];

/** The Schedule between seasons: no matches, two old nights with timeslots. */
const renderSeason = (input: Partial<Input> = {}) =>
  renderHook(() =>
    useScheduleSeason({
      matches: [],
      matchesLoading: false,
      matchDates: new Set(),
      slotNights: [NOV_12, NOV_19],
      nights: [NOV_12, NOV_19],
      today: TODAY,
      ...input,
    })
  ).result.current;

describe('useScheduleSeason', () => {
  beforeEach(() => {
    mockPhase.mockReturnValue(BETWEEN);
  });

  it('passes on where the league is', () => {
    expect(renderSeason()).toMatchObject({
      phase: 'between',
      activeStart: null,
      nextStart: JAN_7,
      isLoading: false,
    });
  });

  describe('isLoading', () => {
    it('waits for the matches', () => {
      expect(renderSeason({ matches: undefined, matchesLoading: true }).isLoading).toBe(true);
    });

    it('waits for the season only when there are no matches', () => {
      mockPhase.mockReturnValue({ ...UNKNOWN, isLoading: true });

      expect(renderSeason().isLoading).toBe(true);
      expect(renderSeason({ matches: someMatches }).isLoading).toBe(false);
      // A first read that failed: the page shows its error, not a skeleton.
      expect(renderSeason({ matches: undefined }).isLoading).toBe(false);
    });

    it('waits for the posted nights only between seasons', () => {
      expect(renderSeason({ slotNights: 'loading' }).isLoading).toBe(true);
      expect(renderSeason({ slotNights: 'failed' }).isLoading).toBe(false);
      expect(renderSeason({ slotNights: 'loading', matches: someMatches }).isLoading).toBe(false);

      mockPhase.mockReturnValue(SEASON);
      expect(renderSeason({ slotNights: 'loading' }).isLoading).toBe(false);
    });
  });

  describe('what the page knows about the nights', () => {
    it.each([
      ['season', SEASON, true],
      ['between', BETWEEN, true],
      ['playoffs', PLAYOFFS, false],
      ['unknown', UNKNOWN, false],
    ])('in phase %s', (_name, phase, knowsAllNights) => {
      mockPhase.mockReturnValue(phase);

      expect(renderSeason()).toMatchObject({ nightsUnsure: false, knowsAllNights });
    });

    it.each<[string, Partial<Input>]>([
      ['the matches are not there', { matches: undefined }],
      ['the posted nights are loading', { slotNights: 'loading' }],
      ['the posted nights failed', { slotNights: 'failed' }],
    ])('is unsure while %s', (_name, input) => {
      expect(renderSeason(input)).toMatchObject({ nightsUnsure: true, knowsAllNights: false });
    });
  });

  it('has nothing ahead without matches and without a night after today', () => {
    expect(renderSeason().nothingAhead).toBe(true);
    expect(renderSeason({ nights: [NOV_19, TODAY] }).nothingAhead).toBe(true);
    expect(renderSeason({ nights: [NOV_19, JAN_7] }).nothingAhead).toBe(false);
    expect(renderSeason({ matches: someMatches }).nothingAhead).toBe(false);
    expect(renderSeason({ matches: undefined }).nothingAhead).toBe(false);
  });

  describe('outlookFor', () => {
    it('counts the nights from the first day of the active season', () => {
      mockPhase.mockReturnValue({ ...SEASON, activeStart: NOV_19 });
      // The season's own day wins over the first night with a match.
      const { outlookFor } = renderSeason({ matchDates: new Set([NOV_12]) });

      expect(outlookFor(NOV_12)).toBe('notHere');
      expect(outlookFor(NOV_19)).toBe('slotsOnly');
      expect(outlookFor(JAN_7)).toBe('toCome');
    });

    it('takes the first night with a match when the season read failed', () => {
      mockPhase.mockReturnValue(UNKNOWN);
      const { outlookFor } = renderSeason({ matchDates: new Set([TODAY, NOV_19]) });

      expect(outlookFor(NOV_12)).toBe('unknown');
      expect(outlookFor(NOV_19)).toBe('slotsOnly');
    });

    it('takes the next season with neither, so its opening night is still to come', () => {
      mockPhase.mockReturnValue(PLAYOFFS);
      const { outlookFor } = renderSeason();

      expect(outlookFor('2026-12-31')).toBe('bracket');
      expect(outlookFor(JAN_7)).toBe('toCome');
    });
  });
});
