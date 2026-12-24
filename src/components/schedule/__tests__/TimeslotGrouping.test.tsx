import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TeamTimeslot } from '@/types';

import TimeslotGrouping from '../TimeslotGrouping';

const makeTeamTimeslot = (overrides: Partial<TeamTimeslot> = {}): TeamTimeslot => ({
  id: 'ts-1',
  match_date: '2026-07-04',
  timeslot: '10:00 AM',
  team_id: 'team-1',
  created_at: '2026-06-01T00:00:00.000Z',
  is_back_to_back: false,
  is_double_header: false,
  pair_slot: null,
  match_sequence: null,
  teams: {
    id: 'team-1',
    name: 'Wolves',
    logo_url: null,
    image_url: null,
    divisionName: 'Gold',
  },
  ...overrides,
});

const renderWithRouter = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('TimeslotGrouping', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the loading state while data is loading', () => {
    renderWithRouter(<TimeslotGrouping groupedTimeslots={{}} isLoading />);

    expect(screen.getByText('Loading timeslots...')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders the empty state when there are no timeslots', () => {
    renderWithRouter(<TimeslotGrouping groupedTimeslots={{}} isLoading={false} />);

    expect(screen.getByText('No timeslots scheduled for this date.')).toBeInTheDocument();
    // The card radius token (square), not the old rounded-xl.
    const box = screen.getByText('No timeslots scheduled for this date.').parentElement;
    expect(box).toHaveClass('rounded-card');
    expect(box).not.toHaveClass('rounded-xl');
  });

  it('keeps the literal gradient classes on the timeslot card', () => {
    const grouped: Record<string, TeamTimeslot[]> = { '10:00 AM': [makeTeamTimeslot()] };

    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    const card = screen.getByText('10:00 AM').closest('[class*="from-muted"]');
    expect(card).toHaveClass('bg-gradient-to-br', 'from-muted', 'to-card');
  });

  it('renders the timeslot header and team rows for grouped data', () => {
    const grouped: Record<string, TeamTimeslot[]> = {
      '10:00 AM': [
        makeTeamTimeslot({ id: 'ts-1', team_id: 'team-1' }),
        makeTeamTimeslot({
          id: 'ts-2',
          team_id: 'team-2',
          teams: {
            id: 'team-2',
            name: 'Hawks',
            logo_url: null,
            image_url: null,
            divisionName: 'Silver',
          },
        }),
      ],
    };

    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    // Timeslot header + team count badge.
    expect(screen.getByText('10:00 AM')).toBeInTheDocument();
    expect(screen.getByText('2 teams')).toBeInTheDocument();

    // Team names render (both mobile + desktop layouts render in jsdom).
    expect(screen.getAllByText('Wolves').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Hawks').length).toBeGreaterThan(0);
  });

  it('collapses and expands the timeslot section when the header is clicked', () => {
    const grouped: Record<string, TeamTimeslot[]> = {
      '10:00 AM': [makeTeamTimeslot({ id: 'ts-1', team_id: 'team-1' })],
    };

    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    // First (and only) timeslot is expanded by default, so content is visible.
    expect(screen.getAllByText('Wolves').length).toBeGreaterThan(0);

    const trigger = screen.getByText('10:00 AM').closest('button');
    expect(trigger).not.toBeNull();

    // Collapse: Radix unmounts the CollapsibleContent when closed (no animation in jsdom).
    fireEvent.click(trigger as HTMLButtonElement);
    expect(screen.queryByText('Wolves')).not.toBeInTheDocument();

    // Expand again: content returns.
    fireEvent.click(trigger as HTMLButtonElement);
    expect(screen.getAllByText('Wolves').length).toBeGreaterThan(0);
  });

  // The page keeps the slot the reader opened in the address, so Back opens it.
  it('opens the slot the address names, and reports each open and close', () => {
    const grouped: Record<string, TeamTimeslot[]> = {
      '10:00 AM': [makeTeamTimeslot({ id: 'ts-1', team_id: 'team-1' })],
      '11:00 AM': [
        makeTeamTimeslot({
          id: 'ts-2',
          team_id: 'team-2',
          timeslot: '11:00 AM',
          teams: {
            id: 'team-2',
            name: 'Hawks',
            logo_url: null,
            image_url: null,
            divisionName: 'Gold',
          },
        }),
      ],
    };
    const onSlotToggle = vi.fn();

    renderWithRouter(
      <TimeslotGrouping
        groupedTimeslots={grouped}
        isLoading={false}
        openSlot="11:00 AM"
        onSlotToggle={onSlotToggle}
      />
    );

    // The named later slot is open beside the first.
    expect(screen.getAllByText('Hawks').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Wolves').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByText('11:00 AM').closest('button') as HTMLButtonElement);
    expect(onSlotToggle).toHaveBeenLastCalledWith('11:00 AM', false);

    fireEvent.click(screen.getByText('11:00 AM').closest('button') as HTMLButtonElement);
    expect(onSlotToggle).toHaveBeenLastCalledWith('11:00 AM', true);
  });

  const byeGroup = (): Record<string, TeamTimeslot[]> => ({
    BYE: [
      makeTeamTimeslot({
        id: 'ts-bye',
        team_id: 'team-3',
        timeslot: 'BYE',
        teams: {
          id: 'team-3',
          name: 'Bears',
          logo_url: null,
          image_url: null,
          divisionName: 'Bronze',
        },
      }),
    ],
  });

  it('renders bye-week teams with the BYE WEEK header', () => {
    const grouped = byeGroup();

    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    expect(screen.getByText('BYE WEEK')).toBeInTheDocument();
    const bearsMatches = screen.getAllByText('Bears');
    expect(bearsMatches.length).toBeGreaterThan(0);
    // Bye-week rows carry the "Not playing this week" caption (desktop layout).
    expect(screen.getByText('Not playing this week')).toBeInTheDocument();
  });

  // A team with no name reads "Unknown Team", and the BYE WEEK header folds the
  // section.
  it('names a bye team it does not know, and folds the bye section', () => {
    const grouped = byeGroup();
    grouped.BYE.push(
      makeTeamTimeslot({
        id: 'ts-bye-2',
        team_id: 'team-4',
        timeslot: 'BYE',
        teams: { id: 'team-4', name: '', logo_url: null, image_url: null, divisionName: '' },
      })
    );
    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    expect(screen.getAllByText('Unknown Team').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Not playing this week')).toHaveLength(2);

    fireEvent.click(screen.getByText('BYE WEEK').closest('button') as HTMLButtonElement);
    expect(screen.queryByText('Not playing this week')).not.toBeInTheDocument();
  });

  // orange-600 on the bye rows was about 3:1. The theme's primary text reads
  // at 5.9:1 or better.
  it('colours the bye caption with the primary text colour', () => {
    renderWithRouter(<TimeslotGrouping groupedTimeslots={byeGroup()} isLoading={false} />);

    expect(screen.getByText('Not playing this week')).toHaveClass('text-primary-text');
    expect(screen.getByText('Not playing this week')).not.toHaveClass('text-orange-600');
  });

  // Doug, 2026-12-22: the slots go up before anyone knows who plays who. In the
  // order they were posted, two neighbours looked like a match.
  describe('the teams of one start time', () => {
    const named = (name: string, timeslot = '7:00 PM', overrides: Partial<TeamTimeslot> = {}) =>
      makeTeamTimeslot({
        id: `${name} ${timeslot}`,
        team_id: name,
        timeslot,
        teams: { id: name, name, logo_url: null, image_url: null, divisionName: null },
        ...overrides,
      });
    const renderSlots = (grouped: Record<string, TeamTimeslot[]>, matchupsToCome?: boolean) =>
      renderWithRouter(
        <TimeslotGrouping
          groupedTimeslots={grouped}
          isLoading={false}
          matchupsToCome={matchupsToCome}
        />
      ).container;

    it.each(['7:00 PM', 'BYE'])('stand in a grid by name at %s, on every screen', (time) => {
      const teams = [named('Wolves', time), named('air Mail', time), named('Bears', time)];
      const container = renderSlots({ [time]: teams });

      const [phone, desktop] = [...container.querySelectorAll('.grid')];
      for (const grid of [phone, desktop]) {
        const text = [...grid.children].map((cell) => cell.textContent);
        expect(text[0]).toContain('air Mail');
        expect(text[1]).toContain('Bears');
        expect(text[2]).toContain('Wolves');
      }
      expect(desktop).toHaveClass('grid-cols-2', 'lg:grid-cols-3');
    });

    it('link to their team pages, with both start times of a double header in words', () => {
      const twice = { is_double_header: true };
      const container = renderSlots({
        '7:00 PM': [named('Bears', '7:00 PM', twice)],
        '8:30 PM': [named('Bears', '8:30 PM', twice), named('Wolves', '8:30 PM')],
      });

      const desktop = container.querySelectorAll('.grid')[1] as HTMLElement;
      expect(within(desktop).getByText('Bears', { selector: 'a' })).toHaveAttribute(
        'href',
        '/teams/bears'
      );
      expect(within(desktop).getByText('Double Header (7:00 PM & 8:30 PM)')).toBeInTheDocument();
    });

    // The rows arrive narrowed to the search (filterGroupedTimeslots).
    it('all open for a search, and only a tap of the reader reaches the address', () => {
      const twice = { is_double_header: true };
      const onSlotToggle = vi.fn();
      renderWithRouter(
        <TimeslotGrouping
          groupedTimeslots={{
            '7:00 PM': [named('Bears', '7:00 PM', twice)],
            '8:30 PM': [named('Bears', '8:30 PM', twice), named('Bear Cubs', '8:30 PM')],
            BYE: [named('Bearly', 'BYE')],
          }}
          isLoading={false}
          search="bear"
          onSlotToggle={onSlotToggle}
        />
      );

      const times = screen.getAllByRole('button');
      expect(times).toHaveLength(3);
      for (const time of times) expect(time).toHaveAttribute('aria-expanded', 'true');
      // The other start time is still on the badge of a double header.
      expect(screen.getByText('Double Header (7:00 PM & 8:30 PM)')).toBeInTheDocument();
      expect(onSlotToggle).not.toHaveBeenCalled();

      fireEvent.click(times[1]);
      expect(onSlotToggle.mock.calls).toEqual([['8:30 PM', false]]);
    });

    it('come with one line while the match-ups are still to be posted', () => {
      const slots = { '7:00 PM': [named('Wolves')], '8:00 PM': [named('Bears', '8:00 PM')] };
      renderSlots(slots, true);
      expect(screen.getAllByText('Match-ups are posted later.')).toHaveLength(1);
      cleanup();

      renderSlots(slots);
      expect(screen.queryByText('Match-ups are posted later.')).not.toBeInTheDocument();
    });
  });
});
