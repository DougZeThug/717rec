import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { noteLeftTab, readLeftTab } from '@/utils/schedule/leftTab';

import { useScheduleTabs } from '../useScheduleTabs';

// Today is Tuesday 2026-11-10 in these tests. Last Thursday is 2026-11-05.
const TODAY = new Date(2026, 10, 10, 12, 0, 0);
const TONIGHT = '2026-11-10';
const LAST_WEEK = '2026-11-05';
const TWO_WEEKS_AGO = '2026-10-29';
const NEXT_WEEK = '2026-11-19';

const EMPTY = { completed: 0, upcoming: 0, open: 0 };
const PLAYED = { completed: 6, upcoming: 0, open: 0 };
const TO_PLAY = { completed: 0, upcoming: 6, open: 6 };
const HALF_PLAYED = { completed: 3, upcoming: 3, open: 3 };
const CALLED_OFF = { completed: 0, upcoming: 6, open: 0 };

type Props = Parameters<typeof useScheduleTabs>[0];

const baseProps: Props = {
  visit: 'first',
  nightKey: LAST_WEEK,
  ready: true,
  night: PLAYED,
  hasSlots: true,
  slotsLoading: false,
  pickedByHand: false,
  linkedTab: null,
};

const renderTabs = (props: Partial<Props>) =>
  renderHook((p: Props) => useScheduleTabs(p), { initialProps: { ...baseProps, ...props } });

describe('useScheduleTabs', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TODAY);
    sessionStorage.clear();
    // Every test in a file shares one entry of the browser history.
    window.history.replaceState(null, '');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // The night the page opens on: what that night holds decides, not the season.
  it.each([
    ['a played night', LAST_WEEK, PLAYED, 'completed'],
    ['a past night with some scores missing', LAST_WEEK, HALF_PLAYED, 'completed'],
    ['a past night with no scores at all', LAST_WEEK, TO_PLAY, 'upcoming'],
    ['a past night with timeslots only', LAST_WEEK, EMPTY, 'timeslots'],
    ['tonight, before the first score', TONIGHT, TO_PLAY, 'upcoming'],
    ['tonight, with some matches still to play', TONIGHT, HALF_PLAYED, 'upcoming'],
    ['tonight, all played', TONIGHT, PLAYED, 'completed'],
    ['tonight, all called off', TONIGHT, CALLED_OFF, 'upcoming'],
    ['tonight, before its matches exist', TONIGHT, EMPTY, 'timeslots'],
    ['a future night', NEXT_WEEK, TO_PLAY, 'upcoming'],
    ['a future night before its matches exist', NEXT_WEEK, EMPTY, 'timeslots'],
  ])('opens %s on the right tab', (_name, nightKey, night, tab) => {
    sessionStorage.setItem('scheduleActiveTab', tab === 'completed' ? 'upcoming' : 'completed');
    const { result } = renderTabs({ nightKey, night });

    expect(result.current.activeTab).toBe(tab);
    expect(sessionStorage.getItem('scheduleActiveTab')).toBe(tab);
  });

  it('waits for the matches to load', () => {
    const { result, rerender } = renderTabs({ ready: false, night: EMPTY });
    expect(result.current.activeTab).toBe('timeslots');

    rerender(baseProps);
    expect(result.current.activeTab).toBe('completed');
  });

  // The page opens on a guess and moves off it when the data is there. That is
  // still the page's own choice, so the kept-tab rule must not apply.
  it('picks again by the same rule when the page moves to another night itself', () => {
    const { result, rerender } = renderTabs({ nightKey: NEXT_WEEK, night: EMPTY });
    expect(result.current.activeTab).toBe('timeslots');

    rerender(baseProps);
    expect(result.current.activeTab).toBe('completed');
  });

  describe('a night picked by hand', () => {
    const pick = (props: Partial<Props>): Props => ({ ...baseProps, pickedByHand: true, ...props });

    it.each([
      ['timeslots', { night: PLAYED, hasSlots: true }],
      ['upcoming', { night: HALF_PLAYED }],
      ['completed', { night: PLAYED }],
    ])('keeps %s while it has something for that night', (tab, props) => {
      const { result, rerender } = renderTabs({});
      act(() => result.current.handleTabChange(tab));

      rerender(pick({ nightKey: TWO_WEEKS_AGO, ...props }));

      expect(result.current.activeTab).toBe(tab);
    });

    it.each([
      ['timeslots', { nightKey: TWO_WEEKS_AGO, night: PLAYED, hasSlots: false }, 'completed'],
      ['upcoming', { nightKey: TWO_WEEKS_AGO, night: PLAYED }, 'completed'],
      ['completed', { nightKey: NEXT_WEEK, night: TO_PLAY }, 'upcoming'],
      ['completed', { nightKey: NEXT_WEEK, night: EMPTY }, 'timeslots'],
    ])('leaves %s when it has nothing there', (from, props, to) => {
      const { result, rerender } = renderTabs({});
      act(() => result.current.handleTabChange(from));

      rerender(pick(props));

      expect(result.current.activeTab).toBe(to);
    });

    // An address that names a night opens before the list of posted nights is
    // there. "No timeslots" is not known yet, so the tab must not move for it.
    describe('from Timeslots, while the posted nights still load', () => {
      const waiting = pick({ nightKey: TWO_WEEKS_AGO, hasSlots: false, slotsLoading: true });

      /** On Timeslots, the reader goes to another night too early to know its slots. */
      const goTooEarly = () => {
        const view = renderTabs({ slotsLoading: true });
        act(() => view.result.current.handleTabChange('timeslots'));
        view.rerender(waiting);
        return view;
      };

      it('stays while it waits, and then too when the night has timeslots', () => {
        const { result, rerender } = goTooEarly();
        expect(result.current.activeTab).toBe('timeslots');

        rerender({ ...waiting, hasSlots: true, slotsLoading: false });
        expect(result.current.activeTab).toBe('timeslots');
      });

      it('stays when the list could not be read: the night may have timeslots', () => {
        const { result, rerender } = goTooEarly();

        rerender({ ...waiting, slotsLoading: false, slotsFailed: true });
        expect(result.current.activeTab).toBe('timeslots');
      });

      it('moves once the list is there and the night has no timeslots', () => {
        const { result, rerender } = goTooEarly();
        expect(result.current.activeTab).toBe('timeslots');

        rerender({ ...waiting, slotsLoading: false });
        expect(result.current.activeTab).toBe('completed');
      });

      // Upcoming has nothing for this night, so a late pick would leave it.
      it('keeps a tab the reader taps during the wait', () => {
        const { result, rerender } = goTooEarly();
        act(() => result.current.handleTabChange('upcoming'));
        expect(result.current.activeTab).toBe('upcoming');

        rerender({ ...waiting, slotsLoading: false });
        expect(result.current.activeTab).toBe('upcoming');
      });

      it('still picks for the next night after a tap during the wait', () => {
        const { result, rerender } = goTooEarly();
        act(() => result.current.handleTabChange('upcoming'));

        rerender({ ...waiting, nightKey: LAST_WEEK });
        expect(result.current.activeTab).toBe('completed');
      });
    });
  });

  // A score that lands while the reader looks at Upcoming must not pull them away.
  it('never moves the tab for data that changes on the same night', () => {
    const tonight = { ...baseProps, nightKey: TONIGHT, night: TO_PLAY };
    const { result, rerender } = renderTabs(tonight);
    expect(result.current.activeTab).toBe('upcoming');

    // The last score goes in, then it is taken back.
    rerender({ ...tonight, night: PLAYED });
    expect(result.current.activeTab).toBe('upcoming');
    rerender({ ...tonight, night: HALF_PLAYED });
    expect(result.current.activeTab).toBe('upcoming');
  });

  // The Schedule link, pressed while the page is open: a new visit, also when it
  // lands on the night already on screen.
  it('picks by the rule again on a new visit, over the tab and the night picked by hand', () => {
    const byHand = { ...baseProps, pickedByHand: true };
    const { result, rerender } = renderTabs({ isReturning: true });
    rerender({ ...byHand, nightKey: TWO_WEEKS_AGO });
    rerender(byHand);
    act(() => result.current.handleTabChange('timeslots'));
    rerender(byHand);
    expect(result.current.activeTab).toBe('timeslots');

    rerender({ ...baseProps, visit: 'second' });

    expect(result.current.activeTab).toBe('completed');
  });

  it('keeps a tab the reader picks', () => {
    const { result, rerender } = renderTabs({ linkedTab: 'upcoming' });
    act(() => result.current.handleTabChange('timeslots'));
    rerender({ ...baseProps, linkedTab: 'upcoming', night: HALF_PLAYED });

    expect(result.current.activeTab).toBe('timeslots');
    expect(sessionStorage.getItem('scheduleActiveTab')).toBe('timeslots');
  });

  describe('a link to one match', () => {
    // (a) Doug, 2026-11-10: a link to last week's unscored match opens Upcoming,
    // where its card is, not Completed with no card.
    it('opens the tab of that match, not the tab of the night', () => {
      expect(
        renderTabs({ night: HALF_PLAYED, linkedTab: 'upcoming' }).result.current.activeTab
      ).toBe('upcoming');
      // On league night the rule says Upcoming; a finished match is on Completed.
      expect(
        renderTabs({ nightKey: TONIGHT, night: HALF_PLAYED, linkedTab: 'completed' }).result.current
          .activeTab
      ).toBe('completed');
    });

    it('is followed when the page moves to its night after the first pick', () => {
      const { result, rerender } = renderTabs({ nightKey: NEXT_WEEK, night: EMPTY });

      rerender({ ...baseProps, night: HALF_PLAYED, linkedTab: 'upcoming' });

      expect(result.current.activeTab).toBe('upcoming');
    });

    // The hash can stay in the address, so a later pick by hand ignores it.
    it('is ignored when the reader comes back to that night by hand', () => {
      const { result, rerender } = renderTabs({ night: HALF_PLAYED, linkedTab: 'upcoming' });
      act(() => result.current.handleTabChange('completed'));
      rerender({ ...baseProps, nightKey: TWO_WEEKS_AGO, pickedByHand: true });

      rerender({ ...baseProps, night: HALF_PLAYED, linkedTab: 'upcoming', pickedByHand: true });

      expect(result.current.activeTab).toBe('completed');
    });
  });

  // Back from a team page. The rule would say Completed for this past night, but
  // the reader had picked Timeslots: Back keeps it.
  describe('coming Back to the page', () => {
    it('ignores a stored tab on a fresh arrival', () => {
      sessionStorage.setItem('scheduleActiveTab', 'timeslots');
      const { result } = renderTabs({ isReturning: false });
      expect(result.current.activeTab).toBe('completed');
      expect(sessionStorage.getItem('scheduleActiveTab')).toBe('completed');
    });

    it('keeps the tab the reader left instead of picking one for the night', () => {
      sessionStorage.setItem('scheduleActiveTab', 'timeslots');
      const { result } = renderTabs({ isReturning: true });
      expect(result.current.activeTab).toBe('timeslots');
      expect(sessionStorage.getItem('scheduleActiveTab')).toBe('timeslots');
    });

    it('uses the hand rule once the reader picks another night', () => {
      sessionStorage.setItem('scheduleActiveTab', 'timeslots');
      const { result, rerender } = renderTabs({ isReturning: true });

      rerender({
        ...baseProps,
        isReturning: true,
        nightKey: TWO_WEEKS_AGO,
        hasSlots: false,
        pickedByHand: true,
      });

      expect(result.current.activeTab).toBe('completed');
    });

    it('picks for the night as usual when no tab was stored', () => {
      const { result } = renderTabs({ isReturning: true });
      expect(result.current.activeTab).toBe('completed');
    });

    // A typed address or a link from outside: the router gives it no key of its own.
    it('keeps the tab the reader tapped on a page a direct link opened', () => {
      const first = renderTabs({ night: EMPTY });
      expect(first.result.current.activeTab).toBe('timeslots');
      act(() => first.result.current.handleTabChange('completed'));
      first.unmount();
      // A later visit left another tab in the session.
      sessionStorage.setItem('scheduleActiveTab', 'upcoming');

      const back = renderTabs({ night: EMPTY });
      expect(back.result.current.activeTab).toBe('completed');
    });

    it('notes no tab of its own choice there, so a reload picks anew', () => {
      renderTabs({});
      expect(readLeftTab()).toBeNull();
    });

    it('notes the tab again when a tidied address makes a new entry', () => {
      const { result, rerender } = renderTabs({ entryKey: 'one' });
      act(() => result.current.handleTabChange('upcoming'));
      window.history.replaceState({ key: 'two' }, '');
      rerender({ ...baseProps, entryKey: 'two' });
      expect(readLeftTab()).toBe('upcoming');
    });

    it('takes the tab of each entry on Back between two nights of the open page', () => {
      const { result, rerender } = renderTabs({ entryKey: 'two', nightKey: TWO_WEEKS_AGO });
      expect(result.current.activeTab).toBe('completed');

      window.history.replaceState(null, '');
      noteLeftTab('timeslots');
      const back = { ...baseProps, entryKey: 'one', isReturning: true };
      rerender({ ...back, nightKey: TWO_WEEKS_AGO });
      rerender(back);
      expect(result.current.activeTab).toBe('timeslots');

      // Another night by hand follows the usual rule again.
      rerender({ ...back, nightKey: TONIGHT, hasSlots: false, pickedByHand: true });
      expect(result.current.activeTab).toBe('completed');
    });
  });
});
