import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';
import { groupMatchesByTimeSlot } from '@/utils/timeUtils';

// Return a stable theme so the light/dark branch is deterministic.
vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'light', theme: 'light' }),
}));

// Replace the child with a sentinel so we avoid useBatchHeadToHead / MatchCard.
vi.mock('@/components/schedule/TimeSlotMatchGroup', () => ({
  default: ({
    timeSlot,
    matches,
    startOpen,
    heading,
  }: {
    timeSlot: string;
    matches: Match[];
    startOpen?: boolean;
    heading?: string;
  }) => (
    <div
      data-heading={heading}
      data-testid="time-slot-group"
      data-slot={timeSlot}
      data-start-open={String(startOpen)}
    >
      {timeSlot} ({matches.length})
    </div>
  ),
}));

import DateMatchGroup from '../DateMatchGroup';

const date = new Date(2026, 5, 24); // Wednesday, June 24 2026
const formattedDate = format(date, 'EEEE, MMMM d');

const matches: Match[] = [
  { id: 'm1', team1Id: 't1', team2Id: 't2', date: '2026-06-24T23:00:00Z', iscompleted: false },
  { id: 'm2', team1Id: 't3', team2Id: 't4', date: '2026-06-25T00:30:00Z', iscompleted: false },
];

describe('DateMatchGroup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prints the day as a mono dateline on the paper look, full date for screen readers', () => {
    render(<DateMatchGroup date={date} matches={matches} isCurrentDay />);

    expect(screen.getByText('WED 06.24.26')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText(formattedDate)).toHaveClass('sr-only');
  });

  it('is a heading, with its start times one level below', () => {
    render(<DateMatchGroup date={date} matches={matches} isCurrentDay />);

    const heading = screen.getByRole('heading', { level: 3, name: new RegExp(formattedDate) });
    expect(heading.querySelector('button')).toHaveAttribute('aria-expanded', 'true');
    for (const group of screen.getAllByTestId('time-slot-group')) {
      expect(group).toHaveAttribute('data-heading', 'h4');
    }
  });

  it('renders the formatted date header and one TimeSlotMatchGroup per time slot', () => {
    render(<DateMatchGroup date={date} matches={matches} isCurrentDay />);

    expect(screen.getByText(formattedDate)).toBeInTheDocument();

    // Compare against the real grouping utility (runs for real) so the
    // assertion is timezone-independent.
    const expectedSlots = Object.keys(groupMatchesByTimeSlot(matches)).sort();
    const rendered = screen
      .getAllByTestId('time-slot-group')
      .map((el) => el.getAttribute('data-slot'))
      .sort();

    expect(rendered).toEqual(expectedSlots);
    expect(rendered.length).toBeGreaterThan(0);
  });

  // Back from a team page: the slot the reader had open is named in the address.
  it('starts the time group the address names open, and only that one', () => {
    const slots = Object.keys(groupMatchesByTimeSlot(matches));
    const named = slots[slots.length - 1];
    render(<DateMatchGroup date={date} matches={matches} isCurrentDay openSlot={named} />);

    const startOpen = screen
      .getAllByTestId('time-slot-group')
      .filter((el) => el.getAttribute('data-start-open') === 'true')
      .map((el) => el.getAttribute('data-slot'));
    expect(startOpen).toEqual([named]);
  });

  it('collapses when the trigger is clicked (aria-expanded toggles to false)', async () => {
    const user = userEvent.setup();
    render(<DateMatchGroup date={date} matches={matches} isCurrentDay />);

    const trigger = screen.getByRole('button', { name: new RegExp(formattedDate) });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  // axe aria-valid-attr-value: the hand-made id held the date's spaces. Radix
  // now sets both ends, so aria-controls names the real content element.
  it('points aria-controls at the open content by a valid id', () => {
    render(<DateMatchGroup date={date} matches={matches} isCurrentDay />);

    const trigger = screen.getByRole('button', { name: new RegExp(formattedDate) });
    const controls = trigger.getAttribute('aria-controls');
    expect(controls).toBeTruthy();
    expect(controls).not.toMatch(/\s/);
    const content = document.getElementById(controls as string);
    expect(content).not.toBeNull();
    expect(content).toContainElement(screen.getAllByTestId('time-slot-group')[0]);
  });

  it('opens as the first group even when it is not the current day', () => {
    render(<DateMatchGroup date={date} matches={matches} isCurrentDay={false} isFirstGroup />);

    const trigger = screen.getByRole('button', { name: new RegExp(formattedDate) });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByTestId('time-slot-group').length).toBeGreaterThan(0);
  });

  it('stays closed when it is neither the current day nor the first group', () => {
    render(<DateMatchGroup date={date} matches={matches} isCurrentDay={false} />);

    const trigger = screen.getByRole('button', { name: new RegExp(formattedDate) });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryAllByTestId('time-slot-group')).toHaveLength(0);
  });

  it('shows the empty-state message when there are no matches', () => {
    render(<DateMatchGroup date={date} matches={[]} isCurrentDay />);

    expect(screen.getByText('No matches scheduled for this date.')).toBeInTheDocument();
    expect(screen.queryAllByTestId('time-slot-group')).toHaveLength(0);
    // Theme greys, not raw gray-400 / gray-500 (too faint on the paper).
    expect(screen.getByText('No matches scheduled for this date.')).toHaveClass(
      'text-muted-foreground'
    );
    expect(
      screen.getByText('No matches scheduled for this date.').previousElementSibling
    ).toHaveClass('text-muted-foreground/50');
  });
});
