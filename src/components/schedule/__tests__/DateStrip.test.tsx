import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, format, isSameDay } from 'date-fns';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { leagueToday, leagueTodayKey } from '@/utils/leagueNight';

import DateStrip from '../DateStrip';

// Radix ScrollArea measures itself via ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver =
  globalThis.ResizeObserver ||
  (class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  } as unknown as typeof ResizeObserver);

describe('DateStrip', () => {
  // A fixed clock: 2026-12-17 at 5 PM Eastern (22:00 UTC), so UTC and league
  // time (America/New_York) read the same calendar day. "Today" comes from the
  // league date helpers, the same source DateStrip uses, never from the
  // machine's own calendar. The suite below covers the hours when they differ.
  let today: Date;
  let tomorrow: Date;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-17T22:00:00Z'));
    today = leagueToday();
    tomorrow = addDays(today, 1);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders 14 day buttons with today highlighted and the seeded match dot', () => {
    const matchDates = new Set<string>([format(tomorrow, 'yyyy-MM-dd')]);

    render(<DateStrip selectedDate={today} onDateSelect={vi.fn()} matchDates={matchDates} />);

    // The strip is 14 days: today - 3 through today + 10.
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(14);

    // Today's day number is unique across the 14-day window; use it to locate
    // today's button. Today is selected, so it shows the month, not the weekday.
    const todayDay = screen.getByText(format(today, 'd'));
    const todayButton = todayDay.closest('button');
    expect(todayButton).not.toBeNull();
    expect(
      within(todayButton as HTMLButtonElement).getByText(format(today, 'MMM'))
    ).toBeInTheDocument();

    // The seeded date (tomorrow) shows an orange match-dot indicator...
    const tomorrowButton = screen.getByText(format(tomorrow, 'd')).closest('button');
    expect(tomorrowButton).not.toBeNull();
    expect((tomorrowButton as HTMLButtonElement).querySelector('.bg-orange-500')).not.toBeNull();

    // ...and today's (non-seeded) button does not.
    expect((todayButton as HTMLButtonElement).querySelector('.bg-orange-500')).toBeNull();
  });

  it('marks the selected day with the selected styling/scale', () => {
    render(<DateStrip selectedDate={today} onDateSelect={vi.fn()} matchDates={new Set()} />);

    const todayButton = screen.getByText(format(today, 'd')).closest('button');
    expect(todayButton).not.toBeNull();
    expect((todayButton as HTMLButtonElement).className).toContain('scale-105');
    expect((todayButton as HTMLButtonElement).className).toContain('bg-primary');
  });

  // Room for the focus ring (2px + 2px offset) and the 5% growth of the selected
  // chip, which the scroll box would clip. 6px on each side: padding on the left,
  // an empty 2px end item on the right (right padding is not counted in the
  // scroll width of an overflowing row).
  it('leaves 6px of room on each side of the row, so the end chips keep their ring', () => {
    render(<DateStrip selectedDate={today} onDateSelect={vi.fn()} matchDates={new Set()} />);

    const row = screen.getAllByRole('button')[0].parentElement;
    expect(row).toHaveClass('px-1.5', 'after:w-0.5', 'after:shrink-0');
  });

  // scrollIntoView also scrolled the page to show the strip, so coming Back to a
  // Schedule scrolled down the page jumped it to the top and fought the restore.
  it('centres the selected day by scrolling the strip sideways, never the page', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
    const stripScroll = vi.spyOn(Element.prototype, 'scrollTo');

    render(<DateStrip selectedDate={today} onDateSelect={vi.fn()} matchDates={new Set()} />);

    const strip = screen.getAllByRole('button')[0].parentElement?.parentElement;
    expect(stripScroll).toHaveBeenCalledTimes(1);
    expect(stripScroll.mock.contexts[0]).toBe(strip);
    expect(stripScroll).toHaveBeenCalledWith(expect.objectContaining({ left: 0 }));
    expect(scrollIntoView).not.toHaveBeenCalled();

    rafSpy.mockRestore();
    scrollIntoView.mockRestore();
    stripScroll.mockRestore();
  });

  it('makes a chip without a match dot as tall as one with it', () => {
    const matchDates = new Set<string>([format(tomorrow, 'yyyy-MM-dd')]);
    render(<DateStrip selectedDate={today} onDateSelect={vi.fn()} matchDates={matchDates} />);

    const withDot = screen.getByText(format(tomorrow, 'd')).closest('button') as HTMLElement;
    const withoutDot = screen.getByText(format(today, 'd')).closest('button') as HTMLElement;
    expect(withDot.querySelector('.bg-orange-500')).not.toBeNull();
    expect(withoutDot.querySelector('.bg-orange-500')).toBeNull();

    expect(withDot).toHaveClass('min-h-16');
    expect(withoutDot).toHaveClass('min-h-16');
  });

  it('calls onDateSelect with a Date when a non-selected day is clicked', async () => {
    const onDateSelect = vi.fn();
    render(<DateStrip selectedDate={today} onDateSelect={onDateSelect} matchDates={new Set()} />);

    const tomorrowButton = screen.getByText(format(tomorrow, 'd')).closest('button');
    expect(tomorrowButton).not.toBeNull();
    await userEvent.click(tomorrowButton as HTMLButtonElement);

    expect(onDateSelect).toHaveBeenCalledTimes(1);
    const arg = onDateSelect.mock.calls[0][0];
    expect(arg).toBeInstanceOf(Date);
    expect(isSameDay(arg as Date, tomorrow)).toBe(true);
  });

  // UX audit SC-01: the window was a fixed today-3 .. today+10, so a page that
  // opens on the last night played could select a day the strip never renders.
  it('stretches back to include a selected date older than three days', () => {
    const sixDaysAgo = addDays(today, -6);

    render(<DateStrip selectedDate={sixDaysAgo} onDateSelect={vi.fn()} matchDates={new Set()} />);

    // today-6 .. today+10 inclusive.
    expect(screen.getAllByRole('button')).toHaveLength(17);

    const selected = screen
      .getAllByRole('button')
      .find((button) => within(button).queryByText(String(sixDaysAgo.getDate())));
    expect(selected).toBeDefined();
  });

  // CI runs in UTC. Between UTC midnight and Eastern midnight the machine's
  // calendar is a day ahead of league time. The strip must still use the league
  // day: today-3 .. today+10 around the Eastern date, stretched to a selection
  // six league days back.
  describe('after UTC midnight but before Eastern midnight', () => {
    const label = (button: HTMLElement) => button.textContent;

    it.each([
      // Standard time (EST, UTC-5): 9:30 PM Thursday 17 Dec in Eastern.
      { season: 'standard time', now: '2026-12-18T02:30:00Z', leagueKey: '2026-12-17' },
      // Daylight saving time (EDT, UTC-4): 10:30 PM Thursday 16 Jul in Eastern.
      { season: 'daylight saving time', now: '2026-07-17T02:30:00Z', leagueKey: '2026-07-16' },
    ])('uses the Eastern date in $season', ({ now, leagueKey }) => {
      vi.setSystemTime(new Date(now));
      expect(leagueTodayKey()).toBe(leagueKey);

      const leagueDay = leagueToday();
      const sixDaysAgo = addDays(leagueDay, -6);

      render(<DateStrip selectedDate={sixDaysAgo} onDateSelect={vi.fn()} matchDates={new Set()} />);

      // League today-6 .. league today+10 inclusive.
      const buttons = screen.getAllByRole('button');
      expect(buttons).toHaveLength(17);

      // The first chip is the selected day; the last is league today + 10.
      expect(buttons[0]).toHaveAttribute('data-selected', 'true');
      expect(label(buttons[0])).toBe(format(sixDaysAgo, 'MMMd'));
      expect(label(buttons[16])).toBe(format(addDays(leagueDay, 10), 'EEEd'));

      // The "today" ring sits on the Eastern date, six chips after the selection.
      const ringed = buttons.filter((button) => button.classList.contains('ring-1'));
      expect(ringed).toEqual([buttons[6]]);
      expect(label(buttons[6])).toBe(format(leagueDay, 'EEEd'));
    });
  });

  // The strip must always tell the month: on the selected day and on each 1st.
  describe('month label', () => {
    // A fixed window: 2026-10-27 .. 2026-11-09 holds Nov 1 and no other 1st.
    // Noon Eastern (16:00 UTC), so league today is 30 Oct in every time zone.
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-10-30T16:00:00Z'));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const label = (button: HTMLElement) => button.firstElementChild?.textContent;

    it('shows the month on the selected day and on the 1st, the weekday elsewhere', () => {
      const selected = new Date(2026, 9, 30);
      render(<DateStrip selectedDate={selected} onDateSelect={vi.fn()} matchDates={new Set()} />);

      const buttons = screen.getAllByRole('button');

      // 27 Oct is first; index 3 is the selected 30 Oct; index 5 is 1 Nov.
      expect(label(buttons[3])).toBe('Oct');
      expect(label(buttons[5])).toBe('Nov');
      expect(label(buttons[4])).toBe('Sat');
      expect(label(buttons[6])).toBe('Mon');
      expect(buttons[3]).toHaveAttribute('data-selected', 'true');
    });

    it('moves the month label with the selection', () => {
      const { rerender } = render(
        <DateStrip
          selectedDate={new Date(2026, 9, 30)}
          onDateSelect={vi.fn()}
          matchDates={new Set()}
        />
      );
      rerender(
        <DateStrip
          selectedDate={new Date(2026, 10, 3)}
          onDateSelect={vi.fn()}
          matchDates={new Set()}
        />
      );

      const buttons = screen.getAllByRole('button');
      expect(label(buttons[3])).toBe('Fri');
      expect(label(buttons[7])).toBe('Nov');
      expect(buttons[7]).toHaveAttribute('data-selected', 'true');
    });
  });

  it('re-centres rather than rendering hundreds of days for a distant selection', () => {
    render(
      <DateStrip selectedDate={addDays(today, 200)} onDateSelect={vi.fn()} matchDates={new Set()} />
    );

    expect(screen.getAllByRole('button')).toHaveLength(14);
  });
});
