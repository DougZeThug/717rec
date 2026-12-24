import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useTimeslotGrouping } from '@/components/schedule/timeslot-grouping/useTimeslotGrouping';
import { TeamTimeslot } from '@/types';

const makeSlot = (
  id: string,
  timeslot: string,
  teamId: string,
  seq = 1,
  isDh = false
): TeamTimeslot => ({
  id,
  timeslot,
  team_id: teamId,
  match_date: '2026-05-01',
  created_at: '2026-05-01',
  is_back_to_back: false,
  is_double_header: isDh,
  pair_slot: null,
  match_sequence: seq,
  teams: { id: teamId, name: teamId, divisionName: null },
});

describe('useTimeslotGrouping', () => {
  it('groups by timeslot key and deduplicates double headers to first slot', () => {
    const grouped = {
      '8:00 PM': [makeSlot('1', '8:00 PM', 'A', 2, true)],
      '7:00 PM': [makeSlot('2', '7:00 PM', 'A', 1, true), makeSlot('3', '7:00 PM', 'B')],
    };

    const { result } = renderHook(() => useTimeslotGrouping(grouped));

    expect(result.current.regularTimeslots[0].timeslot).toBe('7:00 PM');
    expect(result.current.regularTimeslots[0].teams.map((t) => t.team_id)).toEqual(['A', 'B']);
    // Nobody is left at 8:00, so it has no card ("0 teams").
    expect(result.current.regularTimeslots).toHaveLength(1);
  });

  it('sorts deterministically with BYE last', () => {
    const grouped = {
      BYE: [makeSlot('1', 'BYE', 'A')],
      '9:00 PM': [makeSlot('2', '9:00 PM', 'B')],
      '7:00 PM': [makeSlot('3', '7:00 PM', 'C')],
    };
    const { result } = renderHook(() => useTimeslotGrouping(grouped));
    expect(result.current.regularTimeslots.map((t) => t.timeslot)).toEqual(['7:00 PM', '9:00 PM']);
    expect(result.current.byeWeekTimeslots.map((t) => t.timeslot)).toEqual(['BYE']);
  });

  it('reinitializes expanded defaults when grouped timeslots change', () => {
    const first = { '9:00 PM': [makeSlot('1', '9:00 PM', 'A')] };
    const second = {
      '7:00 PM': [makeSlot('2', '7:00 PM', 'B')],
      '9:00 PM': [makeSlot('3', '9:00 PM', 'C')],
    };
    const { result, rerender } = renderHook(({ grouped }) => useTimeslotGrouping(grouped), {
      initialProps: { grouped: first },
    });

    act(() => result.current.toggleTimeslot('9:00 PM'));
    expect(result.current.expandedTimeslots['9:00 PM']).toBe(false);

    rerender({ grouped: second });
    expect(result.current.expandedTimeslots['7:00 PM']).toBe(true);
    expect(result.current.expandedTimeslots['9:00 PM']).toBe(false);
  });

  it('defaults only first sorted group expanded and toggles state', () => {
    const grouped = {
      '9:00 PM': [makeSlot('2', '9:00 PM', 'B')],
      '7:00 PM': [makeSlot('3', '7:00 PM', 'C')],
    };
    const { result } = renderHook(() => useTimeslotGrouping(grouped));

    expect(result.current.expandedTimeslots['7:00 PM']).toBe(true);
    expect(result.current.expandedTimeslots['9:00 PM']).toBe(false);

    act(() => result.current.toggleTimeslot('9:00 PM'));
    expect(result.current.expandedTimeslots['9:00 PM']).toBe(true);
  });

  // The Timeslots tab polls every minute, and a division chip narrows the
  // night. Both used to rebuild the default, so the slot the reader had opened
  // snapped shut whenever a booking moved.
  describe("keeping the reader's open slots", () => {
    const night: Record<string, TeamTimeslot[]> = {
      '7:00 PM': [makeSlot('1', '7:00 PM', 'A')],
      '8:00 PM': [makeSlot('2', '8:00 PM', 'B')],
      '9:00 PM': [makeSlot('3', '9:00 PM', 'C')],
    };

    it('keeps a slot the reader opened when the night is fetched again', () => {
      const { result, rerender } = renderHook(({ grouped }) => useTimeslotGrouping(grouped), {
        initialProps: { grouped: night },
      });
      act(() => result.current.toggleTimeslot('7:00 PM'));
      act(() => result.current.toggleTimeslot('9:00 PM'));

      // A refetch brings a new object, and one more booking at 8:00.
      rerender({
        grouped: { ...night, '8:00 PM': [...night['8:00 PM'], makeSlot('4', '8:00 PM', 'D')] },
      });

      expect(result.current.expandedTimeslots).toEqual({
        '7:00 PM': false,
        '8:00 PM': false,
        '9:00 PM': true,
      });
    });

    it('keeps it when a chip hides other slots, and a slot that comes back starts closed', () => {
      const { result, rerender } = renderHook(({ grouped }) => useTimeslotGrouping(grouped), {
        initialProps: { grouped: night },
      });
      act(() => result.current.toggleTimeslot('9:00 PM'));

      rerender({ grouped: { '9:00 PM': night['9:00 PM'] } });
      expect(result.current.expandedTimeslots).toEqual({ '9:00 PM': true });

      rerender({ grouped: night });
      expect(result.current.expandedTimeslots).toEqual({
        '7:00 PM': false,
        '8:00 PM': false,
        '9:00 PM': true,
      });
    });

    it('falls back to the first slot when none of the open ones is left', () => {
      const { result, rerender } = renderHook(({ grouped }) => useTimeslotGrouping(grouped), {
        initialProps: { grouped: night },
      });
      act(() => result.current.toggleTimeslot('7:00 PM'));
      act(() => result.current.toggleTimeslot('9:00 PM'));

      rerender({ grouped: { '7:00 PM': night['7:00 PM'], '8:00 PM': night['8:00 PM'] } });

      expect(result.current.expandedTimeslots).toEqual({ '7:00 PM': true, '8:00 PM': false });
    });

    // Back from a team page: the address names the slot the reader had open.
    it('opens the slot the address names, with the first', () => {
      const { result } = renderHook(() => useTimeslotGrouping(night, '9:00 PM'));

      expect(result.current.expandedTimeslots).toEqual({
        '7:00 PM': true,
        '8:00 PM': false,
        '9:00 PM': true,
      });
    });

    it('opens the named slot when the night arrives after the first draw', () => {
      const { result, rerender } = renderHook(
        ({ grouped }) => useTimeslotGrouping(grouped, '9:00 PM'),
        { initialProps: { grouped: {} as Record<string, TeamTimeslot[]> } }
      );

      rerender({ grouped: night });

      expect(result.current.expandedTimeslots['9:00 PM']).toBe(true);
      expect(result.current.expandedTimeslots['7:00 PM']).toBe(true);
    });

    // My team on, for a team that plays twice: its later slot has no card.
    describe('when a start time has no card of its own', () => {
      const early = makeSlot('1', '7:00 PM', 'A', 1, true);
      const late = makeSlot('2', '8:30 PM', 'A', 1, true);
      const mine = { '7:00 PM': [early], '8:30 PM': [late] };

      it('shows one open card, also when the address names the other time', () => {
        const { result } = renderHook(() => useTimeslotGrouping(mine, '8:30 PM'));

        expect(result.current.regularTimeslots.map((t) => t.timeslot)).toEqual(['7:00 PM']);
        expect(result.current.doubleHeaderInfo.get('A')).toEqual(['7:00 PM', '8:30 PM']);
        expect(result.current.expandedTimeslots).toEqual({ '7:00 PM': true });
      });

      it('opens the first card when the only open one goes away', () => {
        const everyone = { ...mine, '8:30 PM': [late, makeSlot('3', '8:30 PM', 'B')] };
        const { result, rerender } = renderHook(({ grouped }) => useTimeslotGrouping(grouped), {
          initialProps: { grouped: everyone },
        });
        act(() => result.current.toggleTimeslot('7:00 PM'));
        act(() => result.current.toggleTimeslot('8:30 PM'));

        rerender({ grouped: mine });

        expect(result.current.expandedTimeslots).toEqual({ '7:00 PM': true });
      });
    });

    describe('with a search', () => {
      type Props = { grouped: Record<string, TeamTimeslot[]>; search: string; slot?: string };
      const renderSearch = (initialProps: Props) =>
        renderHook(
          ({ grouped, search, slot }: Props) => useTimeslotGrouping(grouped, slot ?? null, search),
          { initialProps }
        );
      const allOpen = { '7:00 PM': true, '8:00 PM': true, '9:00 PM': true };

      it('opens every time with a match on arrival, also when the night loads later', () => {
        expect(
          renderSearch({ grouped: night, search: 'a' }).result.current.expandedTimeslots
        ).toEqual(allOpen);

        const { result, rerender } = renderSearch({ grouped: {}, search: 'a' });
        rerender({ grouped: night, search: 'a' });
        expect(result.current.expandedTimeslots).toEqual(allOpen);
      });

      it('opens them all again when the text changes, also over the same times', () => {
        const { result, rerender } = renderSearch({ grouped: night, search: '' });
        expect(result.current.expandedTimeslots).toEqual({
          ...allOpen,
          '8:00 PM': false,
          '9:00 PM': false,
        });

        rerender({ grouped: { ...night }, search: 'a' });
        expect(result.current.expandedTimeslots).toEqual(allOpen);

        act(() => result.current.toggleTimeslot('8:00 PM'));
        rerender({ grouped: night, search: 'ab' });
        expect(result.current.expandedTimeslots).toEqual(allOpen);
      });

      it('keeps a time the reader closed when the night is fetched again', () => {
        const { result, rerender } = renderSearch({ grouped: night, search: 'a' });
        act(() => result.current.toggleTimeslot('8:00 PM'));

        rerender({ grouped: { ...night, BYE: [makeSlot('5', 'BYE', 'E')] }, search: 'a' });
        // A time that is new in the refetch has a match too, so it opens.
        expect(result.current.expandedTimeslots).toEqual({
          ...allOpen,
          '8:00 PM': false,
          BYE: true,
        });
      });

      it('keeps the only time closed when the reader closed it', () => {
        const one = { '8:00 PM': night['8:00 PM'] };
        const { result, rerender } = renderSearch({ grouped: one, search: 'b' });
        act(() => result.current.toggleTimeslot('8:00 PM'));

        rerender({ grouped: { ...one }, search: 'b' });
        expect(result.current.expandedTimeslots).toEqual({ '8:00 PM': false });
      });

      it('goes back to the first time and the named one when it is cleared', () => {
        const { result, rerender } = renderSearch({ grouped: night, search: 'a', slot: '9:00 PM' });

        rerender({ grouped: { ...night }, search: '', slot: '9:00 PM' });
        expect(result.current.expandedTimeslots).toEqual({ ...allOpen, '8:00 PM': false });
      });
    });

    it('ignores a named slot the night does not have', () => {
      const { result } = renderHook(() => useTimeslotGrouping(night, '6:00 PM'));

      expect(result.current.expandedTimeslots).toEqual({
        '7:00 PM': true,
        '8:00 PM': false,
        '9:00 PM': false,
      });
    });
  });
});
