import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import React from 'react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TimeslotMoveOutcome } from '@/hooks/useTimeslotMutation';
import { errorLog } from '@/utils/logger';

import TimeslotsTab from '../TimeslotsTab';

const toast = vi.fn();
const mockUseTeamsQuery = vi.fn();
const mockUseTimeslots = vi.fn();

const deleteTimeslot = vi.fn();
const batchAssignTimeslots = vi.fn();
const batchAssignDoubleHeaders = vi.fn();
const batchAssignByeWeeks = vi.fn();
const removeByeWeek = vi.fn();
const moveTeamBooking = vi.fn();

/** A real uuid: the address only accepts one, so a made-up id would be ignored. */
const TEAM_ID = '3f1b2c8e-5a41-4c9d-9f2a-77b0d6e8c123';

vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/hooks/teams', () => ({ useTeamsQuery: () => mockUseTeamsQuery() }));
vi.mock('@/hooks/useTimeslots', () => ({
  useTimeslots: (...args: unknown[]) => mockUseTimeslots(...args),
}));
vi.mock('@/utils/logger', () => ({ errorLog: vi.fn() }));

type AssignProps = {
  onBatchAssign: (teamIds: string[], timeslot: string) => void;
  onBatchAssignDoubleHeaders: (teamIds: string[], slot1: string, slot2: string) => void;
  isSubmitting?: boolean;
};

vi.mock('@/components/timeslots/TimeslotAssignment', () => ({
  default: ({ onBatchAssign, onBatchAssignDoubleHeaders, isSubmitting }: AssignProps) => (
    <div>
      <span>submitting:{String(isSubmitting)}</span>
      <button onClick={() => onBatchAssign(['team-1', 'team-2'], '7:00 PM')}>batch-regular</button>
      <button onClick={() => onBatchAssign(['team-1', 'team-2'], 'BYE')}>batch-bye</button>
      <button onClick={() => onBatchAssign(['team-1'], '7:00 PM')}>batch-single</button>
      <button onClick={() => onBatchAssignDoubleHeaders(['team-1'], '6:00 PM', '7:00 PM')}>
        batch-double
      </button>
    </div>
  ),
}));

type ListProps = { onDelete: (id: string) => void; canDelete?: boolean };
vi.mock('@/components/timeslots/TimeslotList', () => ({
  default: ({ onDelete, canDelete }: ListProps) => (
    <div>
      <span>canDelete:{String(canDelete)}</span>
      <button onClick={() => onDelete('ts-regular')}>delete-regular</button>
      <button onClick={() => onDelete('ts-bye')}>delete-bye</button>
    </div>
  ),
}));

// The calendar stands in for the real one so a test can move the night the way
// an admin does. The popover around it is flattened at the same time: Radix
// needs pointer-capture support jsdom does not have, and the point here is the
// date change, not the popover.
vi.mock('@/components/ui/calendar', () => ({
  Calendar: ({ onSelect }: { onSelect: (date: Date) => void }) => (
    <button onClick={() => onSelect(new Date(2026, 8, 24, 12))}>pick-another-night</button>
  ),
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  // `asChild` in the real one, so the button inside is what renders.
  PopoverTrigger: ({ children }: { children: React.ReactNode }) => children,
  PopoverContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

/**
 * The section reads the night, the team and the block another admin section
 * asked it to open on out of the address, so it runs inside a router.
 */
const renderTab = (entry = '/admin/timeslots') =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <TimeslotsTab />
    </MemoryRouter>
  );

describe('TimeslotsTab', () => {
  /** The chosen night's own rows, already loaded. */
  const thisNight = {
    timeslots: [
      { id: 'ts-regular', timeslot: '6:00 PM' },
      { id: 'ts-bye', timeslot: 'BYE' },
    ],
    isLoading: false,
    isNightLoaded: true,
    deleteTimeslot,
    batchAssignTimeslots,
    batchAssignDoubleHeaders,
    batchAssignByeWeeks,
    removeByeWeek,
    moveTeamBooking,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTeamsQuery.mockReturnValue({ data: [], isLoading: false });
    mockUseTimeslots.mockReturnValue(thisNight);
    moveTeamBooking.mockResolvedValue('moved');
  });

  it('keeps the assignment form when a refetch fails but the teams are loaded', () => {
    mockUseTeamsQuery.mockReturnValue({
      data: [{ id: TEAM_ID, name: '3 Amigos' }],
      isLoading: false,
      error: new Error('refetch failed'),
      refetch: vi.fn(),
    });
    renderTab();

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  // The two columns load separately. A failed team list must say so where the
  // assignment form would be, and must not take the timeslot list with it.
  it('says so in the assignment column when the teams cannot be loaded', async () => {
    const refetch = vi.fn();
    mockUseTeamsQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('network down'),
      refetch,
    });
    const user = userEvent.setup();
    renderTab();

    expect(screen.getByRole('alert')).toHaveTextContent(
      "We couldn't load the teams. Please try again."
    );
    // The night's own rows are a separate query and still read fine.
    expect(screen.getByText('Current Timeslots')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // It used to open on today, which is a Monday four nights out of five.
  it('opens on the next league night rather than today', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 7, 9)); // Monday 7 September 2026

    renderTab();

    expect(screen.getByRole('button', { name: /THU 09\.10\.26/ })).toBeInTheDocument();
  });

  it('says which block was booked, not just "timeslots assigned"', async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByText('batch-regular'));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Block booked',
          description: expect.stringContaining('2 teams booked for the 7:00 + 7:30 PM block'),
        })
      )
    );
  });

  it('tells the form when a booking is on its way', () => {
    mockUseTimeslots.mockReturnValue({
      ...mockUseTimeslots(),
      isSubmitting: true,
    });

    renderTab();

    expect(screen.getByText('submitting:true')).toBeInTheDocument();
  });

  it('names the team in the toast when a block is booked for one team', async () => {
    mockUseTeamsQuery.mockReturnValue({
      data: [{ id: 'team-1', name: 'Alpha' }],
      isLoading: false,
    });
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByText('batch-single'));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Block booked',
          description: expect.stringContaining('Alpha booked for the 7:00 + 7:30 PM block'),
        })
      )
    );
  });

  it('counts the team in the toast when the one booked is not in the loaded list', async () => {
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByText('batch-single'));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining('1 team booked for the 7:00 + 7:30 PM block'),
        })
      )
    );
  });

  it('shows an error toast when a block booking fails', async () => {
    batchAssignTimeslots.mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByText('batch-regular'));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Couldn't assign timeslots",
          variant: 'destructive',
        })
      )
    );
    expect(errorLog).toHaveBeenCalledWith('Error during batch assignment:', expect.any(Error));
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Block booked' }));
  });

  it('shows an error toast when double headers fail to save', async () => {
    batchAssignDoubleHeaders.mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByText('batch-double'));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Couldn't assign double header timeslots",
          variant: 'destructive',
        })
      )
    );
    expect(errorLog).toHaveBeenCalledWith(
      'Error during double header assignment:',
      expect.any(Error)
    );
    expect(toast).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Double headers set' })
    );
  });

  it('shows an error toast when a timeslot cannot be removed', async () => {
    deleteTimeslot.mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByText('delete-regular'));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Couldn't remove timeslot",
          variant: 'destructive',
        })
      )
    );
    expect(errorLog).toHaveBeenCalledWith('Error removing timeslot:', expect.any(Error));
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Timeslot removed' }));
  });

  it('splits batch assignment between regular and BYE paths', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByText('batch-regular'));
    await waitFor(() =>
      expect(batchAssignTimeslots).toHaveBeenCalledWith(
        expect.any(Date),
        ['team-1', 'team-2'],
        '7:00 PM'
      )
    );
    await user.click(screen.getByText('batch-bye'));
    await waitFor(() =>
      expect(batchAssignByeWeeks).toHaveBeenCalledWith(expect.any(Date), ['team-1', 'team-2'])
    );
  });

  it('assigns double headers with both slots', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByText('batch-double'));
    await waitFor(() =>
      expect(batchAssignDoubleHeaders).toHaveBeenCalledWith(
        expect.any(Date),
        ['team-1'],
        '6:00 PM',
        '7:00 PM'
      )
    );
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Double headers set' }));
  });

  it('deletes regular timeslots via deleteTimeslot and BYE rows via removeByeWeek', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByText('delete-regular'));
    await waitFor(() => expect(deleteTimeslot).toHaveBeenCalledWith('ts-regular'));
    expect(removeByeWeek).not.toHaveBeenCalled();

    await user.click(screen.getByText('delete-bye'));
    await waitFor(() => expect(removeByeWeek).toHaveBeenCalledWith('ts-bye'));
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bye week removed' }));
  });

  // The rows on screen belong to the night before until the newly chosen one
  // loads. Removing by their ids would clear a booking on a night nobody was
  // looking at — and for a back-to-back row the delete goes by team and date,
  // so it would take that team's whole pair on the other night with it.
  it('removes nothing until the night on screen is its own', async () => {
    mockUseTimeslots.mockReturnValue({ ...thisNight, isNightLoaded: false });
    const user = userEvent.setup();
    renderTab();

    expect(screen.getByText('canDelete:false')).toBeInTheDocument();

    await user.click(screen.getByText('delete-regular'));
    await user.click(screen.getByText('delete-bye'));

    expect(deleteTimeslot).not.toHaveBeenCalled();
    expect(removeByeWeek).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  // A confirmation left open across a change of date still names a row from the
  // night before. Once the new night loads, `isNightLoaded` is true again, so
  // the id itself has to be refused.
  it('refuses an id the night on screen does not hold', async () => {
    mockUseTimeslots.mockReturnValue({
      ...thisNight,
      timeslots: [{ id: 'ts-other-night', timeslot: '7:00 PM' }],
    });
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByText('delete-regular'));

    expect(deleteTimeslot).not.toHaveBeenCalled();
    expect(removeByeWeek).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("lets the list offer removal once the rows are the chosen night's", () => {
    renderTab();

    expect(screen.getByText('canDelete:true')).toBeInTheDocument();
  });
});

// ── Arriving from an approved request ────────────────────────────────────────

/** The two rows one block writes, for the team the address names. */
const blockRows = (first: string, second: string, teamId = TEAM_ID) => [
  {
    id: 'b-1',
    match_date: '2026-09-17',
    timeslot: first,
    team_id: teamId,
    created_at: '2026-09-10T00:00:00Z',
    is_back_to_back: true,
    is_double_header: false,
    pair_slot: second,
    match_sequence: 1,
  },
  {
    id: 'b-2',
    match_date: '2026-09-17',
    timeslot: second,
    team_id: teamId,
    created_at: '2026-09-10T00:00:00Z',
    is_back_to_back: true,
    is_double_header: false,
    pair_slot: first,
    match_sequence: 2,
  },
];

describe('TimeslotsTab, opened by an approved request', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTeamsQuery.mockReturnValue({
      data: [{ id: TEAM_ID, name: '3 Amigos' }],
      isLoading: false,
    });
    moveTeamBooking.mockResolvedValue('moved');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const setNight = (timeslots: unknown[], isNightLoaded = true) =>
    mockUseTimeslots.mockReturnValue({
      timeslots,
      isLoading: false,
      isNightLoaded,
      deleteTimeslot,
      batchAssignTimeslots,
      batchAssignDoubleHeaders,
      batchAssignByeWeeks,
      removeByeWeek,
      moveTeamBooking,
    });

  it('opens on the night the address names', () => {
    setNight([]);

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);

    expect(screen.getByRole('button', { name: /THU 09\.17\.26/ })).toBeInTheDocument();
  });

  // A date in the address is only ever an instruction, so a bad one is ignored
  // rather than being allowed to open the section on nothing.
  it('falls back to the next league night when the address names no usable one', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 7, 9)); // Monday 7 September 2026
    setNight([]);

    renderTab(`/admin/timeslots?date=2026-02-31&team=${TEAM_ID}&slot=7%3A00+PM`);

    expect(screen.getByRole('button', { name: /THU 09\.10\.26/ })).toBeInTheDocument();
  });

  it('states the move in words before it is made', () => {
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);

    expect(screen.getByText('Move 3 Amigos')).toBeInTheDocument();
    expect(screen.getByText(/the 6:00 \+ 6:30 PM block/)).toBeInTheDocument();
    expect(screen.getByText(/the 7:00 \+ 7:30 PM block/)).toBeInTheDocument();
  });

  it('makes the move in one press, clearing exactly the old rows', async () => {
    const user = userEvent.setup();
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);
    await user.click(screen.getByRole('button', { name: 'Move them' }));

    await waitFor(() =>
      expect(moveTeamBooking).toHaveBeenCalledWith(expect.any(Date), TEAM_ID, '7:00 PM', [
        'b-1',
        'b-2',
      ])
    );
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Block booked',
        description: expect.stringContaining('3 Amigos booked for the 7:00 + 7:30 PM block'),
      })
    );
  });

  it('takes the instruction out of the address once the move is made', async () => {
    const user = userEvent.setup();
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);
    await user.click(screen.getByRole('button', { name: 'Move them' }));

    await waitFor(() => expect(screen.queryByText('Move 3 Amigos')).not.toBeInTheDocument());
  });

  // The move already said why it could not happen. The card has to stay, or
  // the admin has nothing to press after changing the night.
  it('leaves the card up when the move was refused', async () => {
    const user = userEvent.setup();
    moveTeamBooking.mockResolvedValue('refused');
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);
    await user.click(screen.getByRole('button', { name: 'Move them' }));

    await waitFor(() => expect(moveTeamBooking).toHaveBeenCalled());
    expect(screen.getByText('Move 3 Amigos')).toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
  });

  // moveTeamBooking already raised the reason, so only a log line is left.
  it('adds no second toast when the move throws', async () => {
    const user = userEvent.setup();
    moveTeamBooking.mockRejectedValueOnce(new Error('boom'));
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);
    await user.click(screen.getByRole('button', { name: 'Move them' }));

    await waitFor(() =>
      expect(errorLog).toHaveBeenCalledWith('Error moving a booking:', expect.any(Error))
    );
    expect(toast).not.toHaveBeenCalled();
    expect(screen.getByText('Move 3 Amigos')).toBeInTheDocument();
  });

  it('offers no button, and no guess, when the team has two games that night', () => {
    setNight([
      ...blockRows('6:00 PM', '6:30 PM'),
      {
        id: 'c-1',
        match_date: '2026-09-17',
        timeslot: '8:00 PM',
        team_id: TEAM_ID,
        created_at: '2026-09-10T00:00:00Z',
        is_back_to_back: true,
        is_double_header: true,
        pair_slot: '8:30 PM',
        match_sequence: 1,
      },
    ]);

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);

    expect(screen.getByText('3 Amigos has two games that night')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move them' })).not.toBeInTheDocument();
  });

  it('gives a bye in one press, naming what it removes', async () => {
    const user = userEvent.setup();
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=BYE`);
    expect(screen.getByText(/removes the 6:00 \+ 6:30 PM block/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Give the bye' }));

    await waitFor(() =>
      expect(moveTeamBooking).toHaveBeenCalledWith(expect.any(Date), TEAM_ID, 'BYE', ['b-1', 'b-2'])
    );
  });

  // The requested time is free text, so it can be anything. Nothing is booked
  // on a guess.
  it('asks the admin to pick a block when the requested time is not one', () => {
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7ish`);

    expect(screen.getByText('The requested time is not a block')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move them' })).not.toBeInTheDocument();
  });

  it('raises no card at all when the address names no team', () => {
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab('/admin/timeslots?date=2026-09-17&slot=7%3A00+PM');

    expect(screen.queryByText(/^Move 3 Amigos$/)).not.toBeInTheDocument();
  });

  it('puts the card away when the admin says not now', async () => {
    const user = userEvent.setup();
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);
    await user.click(screen.getByRole('button', { name: 'Not now' }));

    await waitFor(() => expect(screen.queryByText('Move 3 Amigos')).not.toBeInTheDocument());
    expect(moveTeamBooking).not.toHaveBeenCalled();
  });

  // The rows on screen belong to the night before until the newly chosen one
  // loads. Planning against them would clear bookings on a night nobody was
  // looking at, because a move clears by row id.
  it('plans nothing until the night on screen is its own', () => {
    setNight(blockRows('6:00 PM', '6:30 PM'), false);

    renderTab(`/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`);

    expect(screen.queryByText('Move 3 Amigos')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move them' })).not.toBeInTheDocument();
  });

  it('shows the words a team used when they name no block', () => {
    setNight(blockRows('6:00 PM', '6:30 PM'));

    renderTab(
      `/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&asked=${encodeURIComponent('as early as possible')}`
    );

    expect(screen.getByText(/"as early as possible"/)).toBeInTheDocument();
  });
});

// ── A second approval, arriving while this section is already open ───────────

/**
 * Stands in for the "Open Timeslots" button on an approval's toast.
 *
 * That button changes the address while this section stays on screen, because
 * the dashboard navigates even when Timeslots is already the open section. The
 * section is never rebuilt, so whatever it remembers about the last
 * instruction is still there when the next one lands.
 */
const ApprovalToast = ({ to }: { to: string }) => {
  const navigate = useNavigate();
  return <button onClick={() => navigate(to)}>open-timeslots</button>;
};

const renderTabWithApproval = (entry: string, secondApproval: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <ApprovalToast to={secondApproval} />
      <TimeslotsTab />
    </MemoryRouter>
  );

describe('TimeslotsTab, when the admin has looked at another night', () => {
  /** A second team, so the second approval is a different instruction. */
  const OTHER_TEAM_ID = '8c2d4f61-0a93-4e77-9b15-2d6e3f0a9c44';

  const FIRST = `/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`;
  const SECOND = `/admin/timeslots?date=2026-09-17&team=${OTHER_TEAM_ID}&slot=8%3A00+PM`;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTeamsQuery.mockReturnValue({
      data: [
        { id: TEAM_ID, name: '3 Amigos' },
        { id: OTHER_TEAM_ID, name: 'Bag Ladies' },
      ],
      isLoading: false,
    });
    mockUseTimeslots.mockReturnValue({
      timeslots: blockRows('6:00 PM', '6:30 PM', OTHER_TEAM_ID),
      isLoading: false,
      isNightLoaded: true,
      deleteTimeslot,
      batchAssignTimeslots,
      batchAssignDoubleHeaders,
      batchAssignByeWeeks,
      removeByeWeek,
      moveTeamBooking,
    });
    moveTeamBooking.mockResolvedValue('moved');
  });

  /** The night the move was actually made against. */
  const bookedNight = () => format(moveTeamBooking.mock.calls[0][0] as Date, 'yyyy-MM-dd');

  // The night alone used to decide whether an instruction was worth following,
  // so a second approval naming a night this section had already opened did
  // nothing — and the move was made against whatever night the admin had since
  // put on screen.
  it('books the night the second approval names, not the one left on screen', async () => {
    const user = userEvent.setup();
    renderTabWithApproval(FIRST, SECOND);

    await user.click(screen.getByRole('button', { name: 'pick-another-night' }));
    expect(screen.getByRole('button', { name: /THU 09\.24\.26/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'open-timeslots' }));
    expect(screen.getByRole('button', { name: /THU 09\.17\.26/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Move them' }));

    await waitFor(() => expect(moveTeamBooking).toHaveBeenCalled());
    expect(bookedNight()).toBe('2026-09-17');
  });

  it('does the same after the first card was put away', async () => {
    const user = userEvent.setup();
    renderTabWithApproval(FIRST, SECOND);

    await user.click(screen.getByRole('button', { name: 'Not now' }));
    await user.click(screen.getByRole('button', { name: 'pick-another-night' }));

    await user.click(screen.getByRole('button', { name: 'open-timeslots' }));
    await user.click(screen.getByRole('button', { name: 'Move them' }));

    await waitFor(() => expect(moveTeamBooking).toHaveBeenCalled());
    expect(bookedNight()).toBe('2026-09-17');
  });

  // A refused move leaves the card up so the admin can pick a different night
  // and press again. The instruction is still in the address the whole time, so
  // it must not keep pulling the calendar back to the night it names.
  it('leaves the night alone while the same instruction is still in the address', async () => {
    const user = userEvent.setup();
    renderTabWithApproval(SECOND, SECOND);

    await user.click(screen.getByRole('button', { name: 'pick-another-night' }));

    expect(screen.getByRole('button', { name: /THU 09\.24\.26/ })).toBeInTheDocument();
    expect(screen.getByText('Move Bag Ladies')).toBeInTheDocument();
  });
});

// ── A move still saving when the next instruction arrives ────────────────────

describe('TimeslotsTab, when a second approval lands while a move is saving', () => {
  const OTHER_TEAM_ID = '8c2d4f61-0a93-4e77-9b15-2d6e3f0a9c44';
  const FIRST = `/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=7%3A00+PM`;

  /** A move that answers only when the test says so. */
  const holdNextMove = () => {
    let resolve!: (outcome: TimeslotMoveOutcome) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<TimeslotMoveOutcome>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    moveTeamBooking.mockReturnValueOnce(promise);
    return {
      finish: (outcome: TimeslotMoveOutcome) =>
        act(async () => {
          resolve(outcome);
          await promise;
        }),
      fail: (error: Error) =>
        act(async () => {
          reject(error);
          await promise.catch(() => undefined);
        }),
    };
  };

  /** Both teams hold the 6:00 block every night, with ids that name both. */
  const rowsFor = (night: string) =>
    [TEAM_ID, OTHER_TEAM_ID].flatMap((teamId) =>
      blockRows('6:00 PM', '6:30 PM', teamId).map((row) => ({
        ...row,
        id: `${night}/${teamId}/${row.match_sequence}`,
        match_date: night,
      }))
    );

  /** What the address holds, and its key: a new key means a navigation. */
  const AddressProbe = () => {
    const { pathname, search, hash, key } = useLocation();
    return (
      <output data-testid="address" data-key={key}>
        {pathname + search + hash}
      </output>
    );
  };

  const address = () => screen.getByTestId('address');

  const renderDashboard = (second: string) =>
    render(
      <MemoryRouter initialEntries={[FIRST]}>
        <ApprovalToast to={second} />
        <AddressProbe />
        <Routes>
          <Route path="/admin/timeslots" element={<TimeslotsTab />} />
          <Route path="*" element={<p>Another page</p>} />
        </Routes>
      </MemoryRouter>
    );

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTeamsQuery.mockReturnValue({
      data: [
        { id: TEAM_ID, name: '3 Amigos' },
        { id: OTHER_TEAM_ID, name: 'Bag Ladies' },
      ],
      isLoading: false,
    });
    mockUseTimeslots.mockImplementation((date: Date) => ({
      timeslots: rowsFor(format(date, 'yyyy-MM-dd')),
      isLoading: false,
      isNightLoaded: true,
      deleteTimeslot,
      batchAssignTimeslots,
      batchAssignDoubleHeaders,
      batchAssignByeWeeks,
      removeByeWeek,
      moveTeamBooking,
    }));
    moveTeamBooking.mockResolvedValue('moved');
  });

  it.each([
    {
      name: 'another night',
      second: `/admin/timeslots?date=2026-09-24&team=${OTHER_TEAM_ID}&slot=8%3A00+PM`,
      night: '2026-09-24',
      nightLabel: /THU 09\.24\.26/,
      teamId: OTHER_TEAM_ID,
      teamName: 'Bag Ladies',
      target: '8:00 PM',
    },
    {
      name: 'another team on the same night',
      second: `/admin/timeslots?date=2026-09-17&team=${OTHER_TEAM_ID}&slot=7%3A00+PM`,
      night: '2026-09-17',
      nightLabel: /THU 09\.17\.26/,
      teamId: OTHER_TEAM_ID,
      teamName: 'Bag Ladies',
      target: '7:00 PM',
    },
    {
      name: 'another block for the same team and night',
      second: `/admin/timeslots?date=2026-09-17&team=${TEAM_ID}&slot=8%3A00+PM`,
      night: '2026-09-17',
      nightLabel: /THU 09\.17\.26/,
      teamId: TEAM_ID,
      teamName: '3 Amigos',
      target: '8:00 PM',
    },
    {
      name: 'the same change in other words',
      second: `${FIRST}&asked=7ish`,
      night: '2026-09-17',
      nightLabel: /THU 09\.17\.26/,
      teamId: TEAM_ID,
      teamName: '3 Amigos',
      target: '7:00 PM',
    },
  ])(
    'keeps the second instruction, for $name, when the first move finishes',
    async ({ second, night, nightLabel, teamId, teamName, target }) => {
      const user = userEvent.setup();
      const firstMove = holdNextMove();
      renderDashboard(second);

      await user.click(screen.getByRole('button', { name: 'Move them' }));
      await user.click(screen.getByRole('button', { name: 'open-timeslots' }));
      await firstMove.finish('moved');

      // The first move is announced as itself, and only it was booked.
      expect(toast).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith({
        title: 'Block booked',
        description: '3 Amigos booked for the 7:00 + 7:30 PM block on THU 09.17.26',
      });
      expect(moveTeamBooking).toHaveBeenCalledTimes(1);

      // The second one is all still there: address, card and night.
      expect(address()).toHaveTextContent(second);
      expect(screen.getByText(`Move ${teamName}`)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: nightLabel })).toBeInTheDocument();

      // Carrying it out books its own team, block and night, by its own rows.
      await user.click(screen.getByRole('button', { name: 'Move them' }));
      await waitFor(() => expect(address()).toHaveTextContent(/^\/admin\/timeslots$/));

      const [bookedDate, ...booked] = moveTeamBooking.mock.calls[1] as [Date, ...unknown[]];
      expect(format(bookedDate, 'yyyy-MM-dd')).toBe(night);
      expect(booked).toEqual([teamId, target, [`${night}/${teamId}/1`, `${night}/${teamId}/2`]]);
      expect(screen.queryByText(`Move ${teamName}`)).not.toBeInTheDocument();
    }
  );

  it('does not navigate when the admin has gone to another page', async () => {
    const user = userEvent.setup();
    const firstMove = holdNextMove();
    renderDashboard('/admin/requests?date=2026-09-17');

    await user.click(screen.getByRole('button', { name: 'Move them' }));
    await user.click(screen.getByRole('button', { name: 'open-timeslots' }));
    expect(screen.getByText('Another page')).toBeInTheDocument();
    const { key } = address().dataset;
    await firstMove.finish('moved');

    expect(address()).toHaveTextContent('/admin/requests?date=2026-09-17');
    expect(address().dataset.key).toBe(key);
  });

  it('clears its own instruction when nothing else has arrived', async () => {
    const user = userEvent.setup();
    const firstMove = holdNextMove();
    renderDashboard(FIRST);

    await user.click(screen.getByRole('button', { name: 'Move them' }));
    expect(screen.getByText('Move 3 Amigos')).toBeInTheDocument();
    await firstMove.finish('moved');

    expect(address()).toHaveTextContent(/^\/admin\/timeslots$/);
    expect(screen.queryByText('Move 3 Amigos')).not.toBeInTheDocument();
  });

  it.each(['refused', 'thrown'])(
    'keeps the second card and adds no toast when the first move is %s',
    async (ending) => {
      const second = `/admin/timeslots?date=2026-09-24&team=${OTHER_TEAM_ID}&slot=8%3A00+PM`;
      const user = userEvent.setup();
      const firstMove = holdNextMove();
      renderDashboard(second);

      await user.click(screen.getByRole('button', { name: 'Move them' }));
      await user.click(screen.getByRole('button', { name: 'open-timeslots' }));
      await (ending === 'refused' ? firstMove.finish('refused') : firstMove.fail(new Error('x')));

      expect(toast).not.toHaveBeenCalled();
      expect(address()).toHaveTextContent(second);
      expect(screen.getByText('Move Bag Ladies')).toBeInTheDocument();
    }
  );
});
