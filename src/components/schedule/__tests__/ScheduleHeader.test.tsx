import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ScheduleHeader from '../ScheduleHeader';

type HeaderProps = React.ComponentProps<typeof ScheduleHeader>;

const NIGHTS = ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24'];

const headerProps = (props: Partial<HeaderProps> = {}): HeaderProps => ({
  nightKey: '2026-12-17',
  onDateSelect: vi.fn(),
  nights: NIGHTS,
  updatedAt: Date.now(),
  isRefreshing: false,
  onRefresh: vi.fn(),
  ...props,
});

const renderHeader = (props?: Partial<HeaderProps>) =>
  render(<ScheduleHeader {...headerProps(props)} />);

const previousArrow = () => screen.getByRole('button', { name: /^Previous league night/ });
const nextArrow = () => screen.getByRole('button', { name: /^Next league night/ });

// Thursday 17 Dec 2026, 7:45 PM in the league's zone: already Friday in UTC.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T00:45:00.000Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('ScheduleHeader', () => {
  it('says which night is on screen, short for the eye and in full for a screen reader', () => {
    renderHeader();

    expect(screen.getByRole('heading', { level: 1, name: 'Schedule' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Thursday, December 17' })
    ).toHaveTextContent('THU 12.17');
    expect(screen.getByText('Tonight')).toBeInTheDocument();
  });

  it('reads the label and the full date out when the night changes', () => {
    const { rerender } = renderHeader();
    const status = screen.getByText('Tonight, Thursday, December 17');
    expect(status).toHaveAttribute('role', 'status');

    rerender(<ScheduleHeader {...headerProps({ nightKey: '2026-12-10' })} />);

    // The same element, so a screen reader hears the change.
    expect(status).toHaveTextContent('Last league night, Thursday, December 10');
  });

  it('says no label while the nights are not known, so it never says a wrong one', () => {
    renderHeader({ nightsUnsure: true, nights: [] });

    expect(screen.queryByText(/today|tonight|league night$/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('THU 12.17');
    // The day is still read out when the night changes.
    expect(screen.getAllByRole('status')[0]).toHaveTextContent(/^Thursday, December 17$/);
  });

  it('prints and says no date while the night is not known, and opens the calendar', async () => {
    renderHeader({ nightKey: null, nightsUnsure: true });

    // Unseen, it keeps the space of the date.
    expect(screen.getByText('THU 00.00')).toHaveClass('invisible');
    expect(screen.queryByText(/December|12\.\d\d|league night/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('status')[0]).toBeEmptyDOMElement();
    for (const name of ['Previous league night', 'Next league night']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }

    await userEvent.click(screen.getByRole('button', { name: 'Change date' }));
    const grid = await screen.findByRole('grid');
    expect(within(grid).queryByRole('gridcell', { selected: true })).not.toBeInTheDocument();
  });

  describe('the arrows', () => {
    it('go to the league night just before and just after, and say which one', async () => {
      const onDateSelect = vi.fn();
      renderHeader({ onDateSelect });

      expect(previousArrow()).toHaveAccessibleName('Previous league night, Thursday, December 10');
      expect(nextArrow()).toHaveAccessibleName('Next league night, Thursday, December 24');

      await userEvent.click(previousArrow());
      await userEvent.click(nextArrow());

      expect(onDateSelect.mock.calls.map(([date]) => format(date, 'yyyy-MM-dd'))).toEqual([
        '2026-12-10',
        '2026-12-24',
      ]);
    });

    it('stay in reach at the last night, and do nothing there', async () => {
      const onDateSelect = vi.fn();
      renderHeader({ nightKey: '2026-12-24', onDateSelect });

      expect(nextArrow()).toHaveAttribute('aria-disabled', 'true');
      expect(nextArrow()).toBeEnabled();
      nextArrow().focus();
      await userEvent.keyboard('{Enter}');

      expect(onDateSelect).not.toHaveBeenCalled();
      expect(nextArrow()).toHaveFocus();
    });

    it('stop at the first night of the season', () => {
      renderHeader({ nightKey: '2026-12-10', seasonStart: '2026-12-05' });

      expect(previousArrow()).toHaveAttribute('aria-disabled', 'true');
    });

    // jsdom does no layout, so this pins the classes.
    it('and Change date are at least 44px each way', () => {
      renderHeader();

      expect(screen.getByRole('button', { name: 'Change date' })).toHaveClass(
        'min-h-11',
        'min-w-11'
      );
      // In px: at large text the width goes to the date between them.
      for (const arrow of [previousArrow(), nextArrow()]) {
        expect(arrow).toHaveClass('min-h-11', 'min-w-[44px]');
      }
    });
  });

  describe('the calendar pop-up', () => {
    const openCalendar = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Change date' }));
      return screen.findByRole('grid');
    };
    const dayButton = (grid: HTMLElement, name: RegExp) =>
      within(grid).getByRole('button', { name });

    // The calendar pop-up's own soft shadow and grey frame lost to the paper
    // frame, and still do.
    it('has the paper frame', async () => {
      renderHeader();
      const paperBox = (await openCalendar()).closest('.paper-overlay');
      expect(paperBox).toHaveClass('border-paper-ink', 'shadow-[4px_4px_0_var(--color-paper-ink)]');
      expect(paperBox).not.toHaveClass('shadow-md', 'border-border', 'bg-popover');
    });

    it('has a name of its own', async () => {
      renderHeader();
      await openCalendar();

      expect(screen.getByRole('dialog', { name: 'Change date' })).toBeInTheDocument();
    });

    it('opens on the month of the night on screen', async () => {
      renderHeader({ nightKey: '2026-10-08' });

      expect(dayButton(await openCalendar(), /October 8th, 2026/)).toBeInTheDocument();
    });

    it('marks the league nights, for the eye and for a screen reader', async () => {
      renderHeader();
      const grid = await openCalendar();

      const leagueNight = dayButton(grid, /December 10th, 2026, league night/);
      expect(leagueNight.closest('[role="gridcell"]')).toHaveClass('after:rounded-full');
      const otherDay = dayButton(grid, /December 11th, 2026/);
      expect(otherDay).not.toHaveAccessibleName(/league night/);
      expect(otherDay.closest('[role="gridcell"]')).not.toHaveClass('after:rounded-full');
    });

    it('hands over the picked day, any day, and closes', async () => {
      const onDateSelect = vi.fn();
      renderHeader({ onDateSelect, seasonStart: '2026-12-05' });
      const grid = await openCalendar();

      // Before the season and not a league night: the calendar is not limited.
      await userEvent.click(dayButton(grid, /December 1st, 2026/));

      expect(onDateSelect).toHaveBeenCalledTimes(1);
      expect(format(onDateSelect.mock.calls[0][0], 'yyyy-MM-dd')).toBe('2026-12-01');
      await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    });

    it('opens again after a pick closed it, on the picked day', async () => {
      const Page = () => {
        const [nightKey, setNightKey] = React.useState('2026-12-17');
        return (
          <ScheduleHeader
            {...headerProps({ nightKey })}
            onDateSelect={(date) => setNightKey(format(date, 'yyyy-MM-dd'))}
          />
        );
      };
      render(<Page />);
      await userEvent.click(dayButton(await openCalendar(), /December 10th, 2026/));
      await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());

      const picked = dayButton(await openCalendar(), /December 10th, 2026/);

      expect(picked.closest('[role="gridcell"]')).toHaveAttribute('aria-selected', 'true');
    });

    it('closes when the selected day is clicked again, without picking a new date', async () => {
      const onDateSelect = vi.fn();
      renderHeader({ onDateSelect });

      await userEvent.click(dayButton(await openCalendar(), /December 17th, 2026/));

      await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
      expect(onDateSelect).not.toHaveBeenCalled();
    });

    it('still closes on Escape', async () => {
      renderHeader();
      await openCalendar();

      await userEvent.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    });

    it('still closes when something outside it is pressed', async () => {
      renderHeader();
      await openCalendar();

      await userEvent.click(document.body);

      await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
    });

    // This calendar has its own copy of the arrow classes; they were 28px wide.
    // The day cells stay narrow so seven fit a phone.
    it('has month arrows at least 44px wide', async () => {
      renderHeader();
      await openCalendar();

      expect(screen.getByRole('button', { name: /previous month/i })).toHaveClass('min-w-[44px]');
      expect(screen.getByRole('button', { name: /next month/i })).toHaveClass('min-w-[44px]');
    });
  });

  describe('the Updated line', () => {
    it('has the time and a refresh button', async () => {
      const onRefresh = vi.fn();
      renderHeader({ onRefresh });

      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));

      expect(onRefresh).toHaveBeenCalledTimes(1);
      // The no-break space keeps the time whole.
      expect(screen.getByText(/^Updated \d+:\d\d\s[AP]M$/)).toBeInTheDocument();
    });

    // At 360 to 389px the line dropped to a third row when the matches arrived.
    // jsdom does no layout, so this pins the class.
    it('needs no more width than its longest word, so it stays beside the date', () => {
      renderHeader();

      expect(screen.getByRole('button', { name: 'Refresh' }).parentElement).toHaveClass(
        'basis-[min-content]'
      );
    });

    it('takes a row of its own after a failed refresh, with Try again', () => {
      renderHeader({ refreshFailed: true });

      const line = screen
        .getAllByText(/Could not refresh\. Showing the last loaded data/)
        .find((element) => element.getAttribute('aria-hidden') === 'true');
      expect(line?.parentElement).toHaveClass('basis-full');
      expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    });
  });
});
