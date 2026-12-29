import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { format } from 'date-fns';
import React from 'react';
import { Link, MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tabs } from '@/components/ui/tabs';
import { __resetEntryMemoryForTests } from '@/hooks/useEntryState';
import { getLeagueTimeUtc } from '@/utils/timezone';

import Schedule from '../Schedule';

class TestErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  override state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  override render() {
    if (this.state.hasError) return <p>Schedule error</p>;
    return this.props.children;
  }
}

const mockUseScheduleData = vi.fn();
const mockUseMatchDates = vi.fn();
const mockUseMatchTimeslots = vi.fn();
const mockUseScheduleTabs = vi.fn();
const mockUseTeamsQuery = vi.fn();
const mockUseMatchManagement = vi.fn();
const mockUseDivisions = vi.fn();
const mockUseTeamMembership = vi.fn();
const mockUseTimeslotDates = vi.fn();

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/hooks/useScheduleData', () => ({
  useScheduleData: () => mockUseScheduleData(),
}));
vi.mock('@/hooks/useMatchDates', () => ({
  useMatchDates: (...args: unknown[]) => mockUseMatchDates(...args),
}));
vi.mock('@/hooks/useMatchTimeslots', () => ({
  useMatchTimeslots: (...args: unknown[]) => mockUseMatchTimeslots(...args),
}));
vi.mock('@/hooks/useTimeslotDates', () => ({
  useTimeslotDates: () => mockUseTimeslotDates(),
}));
vi.mock('@/hooks/useScheduleTabs', () => ({
  useScheduleTabs: (...args: unknown[]) => mockUseScheduleTabs(...args),
}));
vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: (...args: unknown[]) => mockUseTeamsQuery(...args),
}));
vi.mock('@/hooks/useMatchManagement', () => ({
  useMatchManagement: (...args: unknown[]) => mockUseMatchManagement(...args),
}));
vi.mock('@/hooks/useDivisions', () => ({
  useDivisions: () => mockUseDivisions(),
}));
vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => mockUseTeamMembership(),
}));
vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => ({ data: { start_date: '2026-08-20' } }),
  usePlayoffActiveSeason: () => ({ data: undefined }),
}));

vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/schedule/ScheduleHeader', () => ({
  default: ({
    dateRef,
    nights,
    nightsUnsure,
    seasonStart,
    onRefresh,
    refreshFailed,
  }: {
    dateRef?: React.Ref<HTMLHeadingElement>;
    nights: string[];
    nightsUnsure?: boolean;
    seasonStart?: string | null;
    onRefresh: () => void;
    refreshFailed?: boolean;
  }) => (
    <div>
      <h2 ref={dateRef} tabIndex={-1}>
        The date
      </h2>
      <button onClick={onRefresh}>Refresh schedule</button>
      <p>Refresh failed: {refreshFailed ? 'yes' : 'no'}</p>
      <p>Nights: {nights.join(' ')}</p>
      <p>Nights known: {nightsUnsure ? 'no' : 'yes'}</p>
      <p>Season start: {seasonStart}</p>
    </div>
  ),
}));

vi.mock('@/components/schedule/YourNight', () => ({
  default: ({
    nightKey,
    slots,
    slotsFailed,
  }: {
    nightKey: string;
    slots: unknown[];
    slotsFailed?: boolean;
  }) => (
    <p>
      Your night: {nightKey}, {slotsFailed ? 'failed' : slots.length} slots
    </p>
  ),
}));

vi.mock('@/components/schedule/ScheduleContentSkeleton', () => ({
  default: () => <p>Loading schedule...</p>,
}));

const dayKey = (date?: Date | null) => (date ? format(date, 'yyyy-MM-dd') : 'none');

// The real tab row renders inside this stub, so the filter tests use the real
// search field and the real chips.
vi.mock('@/components/schedule/ScheduleContent', () => ({
  default: ({
    filteredMatches,
    activeTab,
    setActiveTab,
    toolbar,
    showAllNights = false,
    groupedTimeslots = {},
    hasFilters = false,
    timeslotsFailed = false,
    onRetryTimeslots,
    searchTerm = '',
    onClear,
    lastPlayedDate,
    nextScheduledDate,
    onEditMatch,
    onDeleteMatch,
    onDateSelect,
    onOpenNight,
    openSlot,
    onSlotToggle,
  }: {
    filteredMatches: Array<{
      id: string;
      team1Details?: { name: string };
      team2Details?: { name: string };
    }>;
    activeTab: string;
    setActiveTab: (value: string) => void;
    toolbar: React.ReactNode;
    showAllNights?: boolean;
    groupedTimeslots?: Record<string, unknown[]>;
    hasFilters?: boolean;
    timeslotsFailed?: boolean;
    onRetryTimeslots?: () => void;
    searchTerm?: string;
    onClear: () => void;
    lastPlayedDate?: Date | null;
    nextScheduledDate?: Date | null;
    onEditMatch?: (match: { id: string }) => void;
    onDeleteMatch?: (matchId: string) => void;
    onDateSelect?: (date: Date) => void;
    onOpenNight?: (date: Date) => void;
    openSlot?: string | null;
    onSlotToggle?: (timeSlot: string, open: boolean) => void;
  }) => (
    <section>
      <Tabs value={activeTab}>{toolbar}</Tabs>
      <p>Open slot: {openSlot ?? 'none'}</p>
      <button onClick={() => onSlotToggle?.('8:00 PM', true)}>Open 8 PM</button>
      <button onClick={() => onSlotToggle?.('7:00 PM', false)}>Close 7 PM</button>
      <button onClick={() => onSlotToggle?.('8:00 PM', false)}>Close 8 PM</button>
      <p>Active tab: {activeTab}</p>
      {filteredMatches.length === 0 ? (
        <p>No matches found</p>
      ) : (
        <p>Showing {filteredMatches.length} matches</p>
      )}
      <p>Timeslot rows: {Object.values(groupedTimeslots).flat().length}</p>
      <p>Timeslots failed: {timeslotsFailed ? 'yes' : 'no'}</p>
      <button onClick={onRetryTimeslots}>Try timeslots again</button>
      <p>Filters on: {hasFilters ? 'yes' : 'no'}</p>
      <p>Search text: [{searchTerm}]</p>
      <p>Nights listed: {showAllNights ? 'every night' : 'one night'}</p>
      <p>Next night: {dayKey(nextScheduledDate)}</p>
      <p>Last played: {dayKey(lastPlayedDate)}</p>
      <button onClick={() => setActiveTab('completed')}>Switch To Completed</button>
      <button onClick={onClear}>Clear filters</button>
      <button onClick={() => onEditMatch?.({ id: 'm-edit' })}>Edit match</button>
      <button onClick={() => onDeleteMatch?.('m-del')}>Delete match</button>
      <button onClick={() => onDateSelect?.(new Date(2026, 11, 24))}>Pick Dec 24</button>
      <button onClick={() => onOpenNight?.(new Date(2026, 11, 3))}>Open Dec 3</button>
    </section>
  ),
}));

// The dialogs are stubbed down to the controls the page wires into them, so the
// page's own submit/close/confirm handlers can be driven without the real forms.
vi.mock('@/components/schedule/MatchFormDialog', () => ({
  default: ({
    isOpen,
    onClose,
    onSubmit,
    teams,
  }: {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: Record<string, unknown>) => void;
    teams: unknown[];
  }) =>
    isOpen ? (
      <div>
        <p>Match form open</p>
        <p>Teams offered: {teams.length}</p>
        <button onClick={() => onSubmit({ date: '2026-12-17' })}>Submit match</button>
        <button onClick={onClose}>Close form</button>
      </div>
    ) : null,
}));
vi.mock('@/components/schedule/DeleteMatchDialog', () => ({
  default: ({
    isOpen,
    onClose,
    onConfirm,
  }: {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
  }) =>
    isOpen ? (
      <div>
        <p>Delete dialog open</p>
        <button onClick={onConfirm}>Confirm delete</button>
        <button onClick={onClose}>Close delete</button>
      </div>
    ) : null,
}));

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

const testQueryClients: QueryClient[] = [];

const scheduleTree = (initialPath = '/schedule') => {
  const queryClient = createTestQueryClient();
  testQueryClients.push(queryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Link to="/schedule">Schedule link</Link>
        <Schedule />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

const renderPage = (initialPath?: string) => render(scheduleTree(initialPath));

/** The search and the chips sit behind this one button. It stays open for the next tap. */
const openFilters = () =>
  fireEvent.click(screen.getByRole('button', { name: /^Search and filter/ }));

const searchFor = (text: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Search teams' }), {
    target: { value: text },
  });

const baseScheduleData = {
  matchesData: [],
  matchesLoading: false,
  upcomingMatches: [],
  completedMatches: [],
};

/** Two real divisions under one chip, plus one of its own — the league's shape. */
const testDivisions = [
  {
    id: 'div-comp-hi',
    name: 'Competitive High',
    display_division: 'Competitive',
    division_weight: 3,
  },
  {
    id: 'div-comp-lo',
    name: 'Competitive Low',
    display_division: 'Competitive',
    division_weight: 3,
  },
  { id: 'div-int', name: 'Intermediate', display_division: 'Intermediate', division_weight: 2 },
];

const matchIn = (
  id: string,
  team1: { teamId: string; divisionId: string; name: string },
  team2: { teamId: string; divisionId: string; name: string }
) => ({
  id,
  team1Id: team1.teamId,
  team2Id: team2.teamId,
  team1Details: { team_id: team1.teamId, name: team1.name, division_id: team1.divisionId },
  team2Details: { team_id: team2.teamId, name: team2.name, division_id: team2.divisionId },
});

describe('Schedule page', () => {
  afterEach(() => {
    cleanup();
    for (const queryClient of testQueryClients) {
      queryClient.clear();
    }
    testQueryClients.length = 0;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    // Every new MemoryRouter starts with the same default entry key.
    __resetEntryMemoryForTests();
    vi.clearAllMocks();

    mockUseScheduleData.mockReturnValue(baseScheduleData);
    mockUseMatchDates.mockReturnValue(new Set());
    mockUseMatchTimeslots.mockReturnValue({
      timeslots: [],
      groupedTimeslots: {},
      isLoading: false,
    });
    mockUseTimeslotDates.mockReturnValue({ timeslotDates: [], isLoading: false, error: null });
    mockUseScheduleTabs.mockReturnValue({ activeTab: 'upcoming', handleTabChange: vi.fn() });
    mockUseTeamsQuery.mockReturnValue({ data: [], isLoading: false });
    mockUseDivisions.mockReturnValue({ divisions: testDivisions, isLoading: false, error: null });
    mockUseTeamMembership.mockReturnValue({ activeMembership: null });
    mockUseMatchManagement.mockReturnValue({
      matches: [],
      editingMatch: null,
      isFormOpen: false,
      deleteMatchId: null,
      isDeleting: false,
      isUpdating: false,
      isCreating: false,
      setEditingMatch: vi.fn(),
      setIsFormOpen: vi.fn(),
      setDeleteMatchId: vi.fn(),
      handleCreateMatch: vi.fn(),
      handleUpdateMatch: vi.fn(),
      handleDeleteMatch: vi.fn(),
    });
  });

  it('shows loading state while schedule data is loading', () => {
    mockUseScheduleData.mockReturnValue({
      ...baseScheduleData,
      matchesLoading: true,
    });

    renderPage();

    expect(screen.getByText('Loading schedule...')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'League matches' })).toBeInTheDocument();
  });

  it('shows empty state when no matches are available', () => {
    renderPage();

    expect(screen.getByText('No matches found')).toBeInTheDocument();
  });

  it('shows success state when matches are present', () => {
    mockUseScheduleData.mockReturnValue({
      ...baseScheduleData,
      upcomingMatches: [
        {
          id: 'm1',
          team1Details: { name: 'Alpha Team' },
          team2Details: { name: 'Beta Team' },
          location: 'Gym A',
        },
      ],
    });

    renderPage();

    expect(screen.getByText('Showing 1 matches')).toBeInTheDocument();
  });

  it('shows an error state when schedule loading throws', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const preventExpectedJsdomError = (event: ErrorEvent) => {
      if (event.error?.message === 'TEST_INTENTIONAL: Schedule hook failure') {
        event.preventDefault();
      }
    };

    try {
      mockUseScheduleData.mockImplementation(() => {
        // Intentionally unique test-only message for easier debug output attribution.
        throw new Error('TEST_INTENTIONAL: Schedule hook failure');
      });

      const queryClient = createTestQueryClient();
      testQueryClients.push(queryClient);
      window.addEventListener('error', preventExpectedJsdomError);
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <TestErrorBoundary>
              <Schedule />
            </TestErrorBoundary>
          </MemoryRouter>
        </QueryClientProvider>
      );

      expect(screen.getByText('Schedule error')).toBeInTheDocument();
      expect(mockUseScheduleData).toHaveBeenCalled();
    } finally {
      window.removeEventListener('error', preventExpectedJsdomError);
      errorSpy.mockRestore();
    }
  });

  it('refreshes the schedule when the header asks for a fresh read', () => {
    const refetchMatches = vi.fn();
    mockUseScheduleData.mockReturnValue({ ...baseScheduleData, refetchMatches });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh schedule' }));

    expect(refetchMatches).toHaveBeenCalledTimes(1);
  });

  it('still opens when a match has a date that cannot be read', () => {
    mockUseScheduleData.mockReturnValue({
      ...baseScheduleData,
      matchesData: [{ id: 'bad', date: 'not-a-date', iscompleted: false }],
      upcomingMatches: [{ id: 'bad', date: 'not-a-date', iscompleted: false }],
    });

    expect(() => renderPage()).not.toThrow();
  });

  it('filters matches by search interaction', () => {
    mockUseScheduleData.mockReturnValue({
      ...baseScheduleData,
      upcomingMatches: [
        {
          id: 'm1',
          team1Details: { name: 'Alpha Team' },
          team2Details: { name: 'Beta Team' },
          location: 'Gym A',
        },
        {
          id: 'm2',
          team1Details: { name: 'Gamma Team' },
          team2Details: { name: 'Delta Team' },
          location: 'Gym B',
        },
      ],
    });

    renderPage();

    expect(screen.getByText('Showing 2 matches')).toBeInTheDocument();

    openFilters();
    searchFor('alpha');

    expect(screen.getByText('Showing 1 matches')).toBeInTheDocument();
  });

  // Doug, 2026-12-22: one night at a time, except for a search or My team.
  it('hands the list the search text, every night for it, and a way to clear it', () => {
    renderPage();

    expect(screen.getByText('Search text: []')).toBeInTheDocument();
    expect(screen.getByText('Nights listed: one night')).toBeInTheDocument();

    openFilters();
    searchFor('alpha');
    expect(screen.getByText('Search text: [alpha]')).toBeInTheDocument();
    expect(screen.getByText('Nights listed: every night')).toBeInTheDocument();

    searchFor('   ');
    expect(screen.getByText('Nights listed: one night')).toBeInTheDocument();

    searchFor('alpha');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Search text: []')).toBeInTheDocument();
  });

  it('hands the band every night with matches or slots, and where the season starts', () => {
    mockUseMatchDates.mockReturnValue(new Set(['2026-12-17', '2026-12-10']));
    mockUseTimeslotDates.mockReturnValue({
      timeslotDates: ['2026-12-24', '2026-12-17'],
      isLoading: false,
      error: null,
    });
    renderPage();

    expect(screen.getByText('Nights: 2026-12-10 2026-12-17 2026-12-24')).toBeInTheDocument();
    expect(screen.getByText('Season start: 2026-08-20')).toBeInTheDocument();
  });

  it('hands Your night the night on screen and all of its slots', () => {
    mockUseMatchTimeslots.mockReturnValue({
      timeslots: [{ id: 's1' }, { id: 's2' }],
      groupedTimeslots: { '6:30 PM': [{ id: 's1' }] },
      isLoading: false,
    });
    renderPage('/schedule?date=2026-12-17');

    expect(screen.getByText('Your night: 2026-12-17, 2 slots')).toBeInTheDocument();
  });

  // A read that failed is never "nothing scheduled", and the band names no night.
  it('tells the page which timeslots reads failed, and reads both again', () => {
    const refetchNight = vi.fn();
    const refetchDates = vi.fn();
    mockUseMatchTimeslots.mockReturnValue({
      timeslots: [],
      groupedTimeslots: {},
      isLoading: false,
      error: 'boom',
      refetch: refetchNight,
    });
    renderPage('/schedule?date=2026-12-17');
    expect(screen.getByText('Your night: 2026-12-17, failed slots')).toBeInTheDocument();
    expect(screen.getByText('Timeslots failed: yes')).toBeInTheDocument();
    expect(screen.getByText('Nights known: yes')).toBeInTheDocument();
    cleanup();

    mockUseTimeslotDates.mockReturnValue({
      timeslotDates: [],
      isLoading: false,
      error: 'boom',
      refetch: refetchDates,
    });
    renderPage('/schedule?date=2026-12-17');
    expect(screen.getByText('Nights known: no')).toBeInTheDocument();
    expect(mockUseScheduleTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({ slotsLoading: false, slotsFailed: true })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try timeslots again' }));

    expect(refetchNight).toHaveBeenCalledTimes(1);
    expect(refetchDates).toHaveBeenCalledTimes(1);
  });

  // The line sits under the list, far below the band, and may go away on the tap.
  it('takes the focus and the view to the date when a night is opened from under the list', () => {
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    renderPage('/schedule?date=2026-12-17');

    fireEvent.click(screen.getByRole('button', { name: 'Open Dec 3' }));

    expect(mockUseScheduleTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({ nightKey: '2026-12-03', pickedByHand: true })
    );
    const date = screen.getByRole('heading', { name: 'The date' });
    expect(date).toHaveFocus();
    expect(scrollIntoView.mock.contexts).toEqual([date]);
  });

  it('changes tabs from interaction', () => {
    const handleTabChange = vi.fn();
    mockUseScheduleTabs.mockReturnValue({ activeTab: 'upcoming', handleTabChange });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Switch To Completed' }));

    expect(handleTabChange).toHaveBeenCalledWith('completed');
  });

  // Doug, 2026-11-10: a link to one match opens the tab that holds it. Its night
  // is where the match is, whatever the address says.
  describe('a link to one match', () => {
    const NIGHT = '2026-11-05';
    const linked = (id: string, iscompleted: boolean) => ({
      id,
      date: `${NIGHT}T23:30:00.000Z`,
      iscompleted,
    });
    const lastTabCall = () => mockUseScheduleTabs.mock.calls.at(-1)?.[0];

    beforeEach(() => {
      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        matchesData: [linked('unscored', false), linked('scored', true)],
      });
    });

    it.each([
      ['with its date', `/schedule?date=${NIGHT}#match-unscored`],
      ['with no date', '/schedule#match-unscored'],
      ['with the wrong date', '/schedule?date=2026-11-19#match-unscored'],
    ])('opens the night of the match (%s)', (_name, path) => {
      renderPage(path);

      expect(lastTabCall()).toMatchObject({
        nightKey: NIGHT,
        linkedTab: 'upcoming',
        pickedByHand: false,
      });
    });

    it('names the Completed tab for a match with a score', () => {
      renderPage('/schedule#match-scored');

      expect(lastTabCall()).toMatchObject({ nightKey: NIGHT, linkedTab: 'completed' });
    });

    it.each(['#match-not-a-match', '#top'])('names no tab for %s', (hash) => {
      renderPage(`/schedule?date=${NIGHT}${hash}`);

      expect(lastTabCall()).toMatchObject({ nightKey: NIGHT, linkedTab: null });
    });

    it('lets the reader leave that night by hand', () => {
      renderPage('/schedule#match-unscored');

      fireEvent.click(screen.getByRole('button', { name: 'Pick Dec 24' }));

      expect(lastTabCall()).toMatchObject({
        nightKey: '2026-12-24',
        linkedTab: null,
        pickedByHand: true,
      });
    });

    it('waits for the matches when the first read failed', () => {
      const path = '/schedule?date=2026-11-19#match-unscored';
      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        matchesData: undefined,
        matchesError: true,
      });
      const { rerender } = renderPage(path);
      expect(lastTabCall()).toMatchObject({ nightKey: '2026-11-19', ready: false });

      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        matchesData: [linked('unscored', false)],
      });
      rerender(scheduleTree(path));

      expect(lastTabCall()).toMatchObject({ nightKey: NIGHT, ready: true });
    });
  });

  // The tab follows what the night on screen holds, not the season.
  it('tells the tab picker what the night holds', () => {
    const match = (id: string, date: string, overrides: Record<string, unknown> = {}) => ({
      id,
      date,
      iscompleted: false,
      ...overrides,
    });
    mockUseScheduleData.mockReturnValue({
      ...baseScheduleData,
      matchesData: [
        match('a', '2026-12-17T23:30:00.000Z', { iscompleted: true }),
        // 9 PM on the same night is already Friday in UTC.
        match('b', '2026-12-18T02:00:00.000Z'),
        match('c', '2026-12-17T23:30:00.000Z', { status: 'canceled' }),
        match('other night', '2026-12-10T23:30:00.000Z', { iscompleted: true }),
      ],
    });
    mockUseTimeslotDates.mockReturnValue({
      timeslotDates: ['2026-12-17'],
      isLoading: false,
      error: null,
    });
    renderPage('/schedule?date=2026-12-17');

    expect(mockUseScheduleTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        night: { completed: 1, upcoming: 2, open: 1 },
        hasSlots: true,
        slotsLoading: false,
        ready: true,
      })
    );
  });

  // The address names a night, so the page is ready before the posted nights are.
  it('tells the tab picker while the posted nights still load', () => {
    mockUseTimeslotDates.mockReturnValue({ timeslotDates: [], isLoading: true, error: null });
    renderPage('/schedule?date=2026-12-17');

    expect(mockUseScheduleTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({ hasSlots: false, slotsLoading: true, ready: true })
    );
  });

  // Back from a team page opens the slot the reader had open, from the address.
  describe('the open time group', () => {
    it('opens the slot the address names', () => {
      renderPage('/schedule?date=2026-11-05&slot=9%3A00+PM');
      expect(screen.getByText('Open slot: 9:00 PM')).toBeInTheDocument();
    });

    it('keeps the slot the reader opens, and forgets it when they close it', () => {
      renderPage('/schedule?date=2026-11-05');

      fireEvent.click(screen.getByRole('button', { name: 'Open 8 PM' }));
      expect(screen.getByText('Open slot: 8:00 PM')).toBeInTheDocument();

      // Closing another slot leaves the kept one alone.
      fireEvent.click(screen.getByRole('button', { name: 'Close 7 PM' }));
      expect(screen.getByText('Open slot: 8:00 PM')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Close 8 PM' }));
      expect(screen.getByText('Open slot: none')).toBeInTheDocument();
    });

    it('forgets the slot when the reader picks another night', () => {
      renderPage('/schedule?date=2026-11-05&slot=9%3A00+PM');

      fireEvent.click(screen.getByRole('button', { name: 'Pick Dec 24' }));

      expect(screen.getByText('Open slot: none')).toBeInTheDocument();
    });

    it('keeps the slot when the reader picks the night already shown', () => {
      renderPage('/schedule?date=2026-12-24&slot=9%3A00+PM');

      fireEvent.click(screen.getByRole('button', { name: 'Pick Dec 24' }));

      expect(screen.getByText('Open slot: 9:00 PM')).toBeInTheDocument();
    });
  });

  // A fresh arrival is not a return, so the tab is picked for the night.
  it('tells the tab picker a fresh arrival is not a return', () => {
    renderPage('/schedule?date=2026-11-05');

    expect(mockUseScheduleTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({ isReturning: false })
    );
  });

  // Back onto an entry this visit made (its key is not 'default'): the tab the
  // reader left is kept.
  it('tells the tab picker when the reader comes Back', () => {
    const queryClient = createTestQueryClient();
    testQueryClients.push(queryClient);
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/', '/schedule?date=2026-11-05']} initialIndex={1}>
          <Schedule />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(mockUseScheduleTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({ isReturning: true })
    );
  });

  // The page publishes its upcoming matches as schema.org SportsEvent data for
  // search engines. Nothing on screen shows it, so only a test that reads the
  // script tag covers the builder — and with an empty match list its per-match
  // body never runs at all.
  describe('the schema.org data for search engines', () => {
    const scheduleJsonLd = () => {
      const scripts = Array.from(
        document.querySelectorAll('script[type="application/ld+json"]')
      ).map((el) => JSON.parse(el.textContent ?? '{}'));
      return scripts.find((data) => data['@type'] === 'ItemList');
    };

    const withUpcoming = (matches: Array<Record<string, unknown>>) => {
      mockUseScheduleData.mockReturnValue({ ...baseScheduleData, upcomingMatches: matches });
      renderPage();
    };

    it('lists each upcoming match as an event, in order', () => {
      withUpcoming([
        {
          id: 'u1',
          date: '2026-12-17',
          location: 'Lanes 1-4',
          team1Details: { name: 'Bag Bandits' },
          team2Details: { name: 'Corn Stars' },
        },
        { id: 'u2', date: '2026-12-24', team1Details: { name: 'Sack Attack' } },
      ]);

      const data = scheduleJsonLd();
      expect(data.itemListElement).toHaveLength(2);
      expect(data.itemListElement[0].position).toBe(1);
      expect(data.itemListElement[0].item).toMatchObject({
        name: 'Bag Bandits vs Corn Stars',
        sport: 'Cornhole',
        startDate: '2026-12-17',
        location: { '@type': 'Place', name: 'Lanes 1-4' },
        homeTeam: { '@type': 'SportsTeam', name: 'Bag Bandits' },
        awayTeam: { '@type': 'SportsTeam', name: 'Corn Stars' },
      });
      // A team that is not set yet reads TBD rather than breaking the feed, and
      // a match with no location simply omits it.
      expect(data.itemListElement[1].item.name).toBe('Sack Attack vs TBD');
      expect(data.itemListElement[1].item.location).toBeUndefined();
    });

    it.each([
      ['postponed', 'https://schema.org/EventPostponed'],
      ['canceled', 'https://schema.org/EventCancelled'],
      [undefined, 'https://schema.org/EventScheduled'],
    ])('reports a %s match as %s', (status, expected) => {
      withUpcoming([
        {
          id: 'u1',
          date: '2026-12-17',
          status,
          team1Details: { name: 'A' },
          team2Details: { name: 'B' },
        },
      ]);

      expect(scheduleJsonLd().itemListElement[0].item.eventStatus).toBe(expected);
    });

    it('publishes an empty list when nothing is scheduled', () => {
      renderPage();

      expect(scheduleJsonLd().itemListElement).toEqual([]);
    });

    it('caps the feed at twenty matches', () => {
      withUpcoming(
        Array.from({ length: 25 }, (_, i) => ({
          id: `u${i}`,
          date: '2026-12-17',
          team1Details: { name: `Team ${i}` },
          team2Details: { name: 'Rivals' },
        }))
      );

      expect(scheduleJsonLd().itemListElement).toHaveLength(20);
    });
  });

  // The page owns the handlers it hands to the header, the content and the two
  // dialogs. Each is a real user path, and none of them was driven by a test.
  describe('the handlers the page hands out', () => {
    const matchManagement = (overrides: Record<string, unknown> = {}) => {
      const base = {
        matches: [],
        editingMatch: null,
        isFormOpen: false,
        deleteMatchId: null,
        isDeleting: false,
        isUpdating: false,
        isCreating: false,
        setEditingMatch: vi.fn(),
        setIsFormOpen: vi.fn(),
        setDeleteMatchId: vi.fn(),
        handleCreateMatch: vi.fn(),
        handleUpdateMatch: vi.fn(),
        handleDeleteMatch: vi.fn(),
      };
      const value = { ...base, ...overrides };
      mockUseMatchManagement.mockReturnValue(value);
      return value;
    };

    /** The date the page asked useMatchTimeslots about, i.e. the selected one. */
    const selectedKey = () => {
      const date = mockUseMatchTimeslots.mock.calls.at(-1)?.[0] as Date;
      return format(date, 'yyyy-MM-dd');
    };

    it('moves to a night the user picks, and stops correcting the date after', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 12, 17, 9, 0));
      matchManagement();
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: 'Pick Dec 24' }));

      expect(selectedKey()).toBe('2026-12-24');
    });

    // The form's open state is the page's to set, and it is what the user sees
    // happen when they choose a match to edit.
    it('opens the form on the match chosen for editing', () => {
      const { setEditingMatch, setIsFormOpen } = matchManagement();
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: 'Edit match' }));

      expect(setEditingMatch).toHaveBeenCalledWith({ id: 'm-edit' });
      expect(setIsFormOpen).toHaveBeenCalledWith(true);
    });

    it('asks to delete the match the list names', () => {
      const { setDeleteMatchId } = matchManagement();
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: 'Delete match' }));

      expect(setDeleteMatchId).toHaveBeenCalledWith('m-del');
    });

    it('creates a match when the form has no match to edit', () => {
      const { handleCreateMatch, handleUpdateMatch } = matchManagement({
        isFormOpen: true,
        editingMatch: null,
      });
      mockUseTeamsQuery.mockReturnValue({ data: [{ id: 't1' }], isLoading: false });
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: 'Submit match' }));

      expect(handleCreateMatch).toHaveBeenCalledWith({ date: '2026-12-17' }, [{ id: 't1' }]);
      expect(handleUpdateMatch).not.toHaveBeenCalled();
    });

    it('opens the form with an empty team list while the teams still load', () => {
      const { handleCreateMatch } = matchManagement({ isFormOpen: true, editingMatch: null });
      mockUseTeamsQuery.mockReturnValue({ data: undefined, isLoading: true });
      renderPage();

      expect(screen.getByText('Teams offered: 0')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Submit match' }));

      expect(handleCreateMatch).toHaveBeenCalledWith({ date: '2026-12-17' }, []);
    });

    it('updates instead when the form was opened on a match', () => {
      const { handleCreateMatch, handleUpdateMatch } = matchManagement({
        isFormOpen: true,
        editingMatch: { id: 'm-edit' },
      });
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: 'Submit match' }));

      expect(handleUpdateMatch).toHaveBeenCalledWith({ date: '2026-12-17' }, []);
      expect(handleCreateMatch).not.toHaveBeenCalled();
    });

    it('closes the match form', () => {
      const { setIsFormOpen } = matchManagement({ isFormOpen: true });
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: 'Close form' }));

      expect(setIsFormOpen).toHaveBeenCalledWith(false);
    });

    it('confirms and cancels a deletion', () => {
      const { handleDeleteMatch, setDeleteMatchId } = matchManagement({ deleteMatchId: 'm-del' });
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
      expect(handleDeleteMatch).toHaveBeenCalledWith([]);

      fireEvent.click(screen.getByRole('button', { name: 'Close delete' }));
      expect(setDeleteMatchId).toHaveBeenCalledWith(null);
    });

    it('retries the read from the error card', () => {
      const refetchMatches = vi.fn();
      matchManagement();
      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        // A first load that failed has no data at all.
        matchesData: undefined,
        matchesError: true,
        matchesErrorMessage: 'Failed to load schedule.',
        refetchMatches,
      });
      renderPage();

      fireEvent.click(screen.getByRole('button', { name: /try again|retry/i }));

      expect(refetchMatches).toHaveBeenCalled();
    });

    // A background refetch that fails after a good load keeps the matches and
    // sets the error beside them. On league night the page polls every minute,
    // so one dropped poll used to swap the whole night for the error card.
    it('keeps the matches on screen when a refresh fails after a good load', () => {
      matchManagement();
      const shown = { id: 'm1', team1Details: { name: 'Alpha' }, team2Details: { name: 'Beta' } };
      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        matchesData: [shown],
        upcomingMatches: [shown],
        matchesError: true,
        matchesErrorMessage: 'Failed to fetch',
        refetchMatches: vi.fn(),
      });
      renderPage();

      expect(screen.getByText('Showing 1 matches')).toBeInTheDocument();
      expect(screen.queryByText('Loading schedule')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      // The header's "Updated" line is told, so it can say the data is the last that loaded.
      expect(screen.getByText('Refresh failed: yes')).toBeInTheDocument();
    });
  });

  // Editing a match opens the form, which is also what makes the page fetch the
  // team list — it is loaded lazily, only once a form needs it.
  it('opens the match form and loads the teams it needs', () => {
    const setEditingMatch = vi.fn();
    mockUseMatchManagement.mockReturnValue({
      ...mockUseMatchManagement(),
      setEditingMatch,
    });
    renderPage();

    // The teams query stays disabled until a form asks for it.
    expect(mockUseTeamsQuery).toHaveBeenLastCalledWith({ enabled: false });

    fireEvent.click(screen.getByRole('button', { name: 'Edit match' }));

    expect(setEditingMatch).toHaveBeenCalledWith({ id: 'm-edit' });
    expect(mockUseTeamsQuery).toHaveBeenLastCalledWith({ enabled: true });
  });

  // The two ways out of the "Nothing scheduled for {date}" card: a link back to
  // the last night played, and one forward to the next league night. The
  // forward one used to be worked out with a strict "later than today", so an
  // unplayed match tonight was not "the next league night" — the card skipped
  // it for next week, and with tonight the only unplayed match left it said "No
  // more league nights are on the schedule yet" on a league night.
  describe("the empty card's two ways out", () => {
    const nextNight = () => screen.getByText(/^Next night:/).textContent;
    const lastPlayed = () => screen.getByText(/^Last played:/).textContent;

    // Match dates are stored as UTC instants and keyed by league night
    // (America/New_York): 6 PM Eastern on the day, as the database stores it.
    const eveningOf = (day: string) => `${day}T23:00:00.000Z`;

    /** An upcoming night: a plain date, or one tagged with a called-off status. */
    type UpcomingNight = string | { date: string; status: 'postponed' | 'canceled' };

    const onThursdayNight = (
      upcoming: UpcomingNight[],
      completed: string[] = [],
      matchDates: string[] = []
    ) => {
      vi.useFakeTimers();
      // Thursday Dec 17, league night, morning.
      vi.setSystemTime(getLeagueTimeUtc(2026, 12, 17, 9, 0));
      mockUseMatchDates.mockReturnValue(new Set(matchDates));
      const upcomingMatches = upcoming.map((night, i) => ({
        id: `u${i}`,
        iscompleted: false,
        ...(typeof night === 'string'
          ? { date: eveningOf(night) }
          : { ...night, date: eveningOf(night.date) }),
      }));
      const completedMatches = completed.map((date, i) => ({
        id: `c${i}`,
        date: eveningOf(date),
        iscompleted: true,
      }));
      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        matchesData: [...upcomingMatches, ...completedMatches],
        upcomingMatches,
        completedMatches,
      });
      renderPage();
    };

    it('counts tonight as the next league night, not next week', () => {
      onThursdayNight(['2026-12-17', '2026-12-24']);

      expect(nextNight()).toBe('Next night: 2026-12-17');
    });

    it('still offers tonight when tonight is the only night left', () => {
      onThursdayNight(['2026-12-17']);

      expect(nextNight()).toBe('Next night: 2026-12-17');
    });

    it('moves on to the next night once tonight has been played', () => {
      // Tonight is no longer upcoming — it is in the completed list.
      onThursdayNight(['2026-12-24'], ['2026-12-17']);

      expect(nextNight()).toBe('Next night: 2026-12-24');
      expect(lastPlayed()).toBe('Last played: 2026-12-17');
    });

    it('has no next night when nothing is left to play', () => {
      onThursdayNight([], ['2026-12-10']);

      expect(nextNight()).toBe('Next night: none');
      expect(lastPlayed()).toBe('Last played: 2026-12-10');
    });

    it('skips a night already in the past', () => {
      // A match left unplayed on a past night is not a night still to come.
      onThursdayNight(['2026-12-10', '2026-12-24']);

      expect(nextNight()).toBe('Next night: 2026-12-24');
    });

    // A called-off match has no result either, so it sits in the upcoming list
    // for good. It is not a night still to come.
    it('skips a night whose only match is canceled', () => {
      onThursdayNight([{ date: '2026-12-17', status: 'canceled' }, '2026-12-24']);

      expect(nextNight()).toBe('Next night: 2026-12-24');
    });

    it('skips a night whose only match is postponed', () => {
      onThursdayNight([{ date: '2026-12-17', status: 'postponed' }, '2026-12-24']);

      expect(nextNight()).toBe('Next night: 2026-12-24');
    });

    it('still counts a night that has one called-off match and one to play', () => {
      onThursdayNight([{ date: '2026-12-17', status: 'canceled' }, '2026-12-17', '2026-12-24']);

      expect(nextNight()).toBe('Next night: 2026-12-17');
    });
  });

  // UX audit SC-01: the page guessed "the upcoming Thursday" before any data
  // existed and stayed there, so on a Friday morning every player checking last
  // night's results saw an empty card.
  describe('opening date', () => {
    /** The date the page asked useMatchTimeslots about, i.e. the selected one. */
    const selectedDate = () => mockUseMatchTimeslots.mock.calls.at(-1)?.[0] as Date | undefined;

    const asKey = (date?: Date) =>
      date &&
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
        date.getDate()
      ).padStart(2, '0')}`;

    /**
     * A night the page can read. A bare day key is a night that was played;
     * `played: false` is one still to come, and a `status` calls it off.
     */
    type Night = string | { date: string; played?: boolean; status?: 'postponed' | 'canceled' };

    /**
     * Stock both the rows the page reads its nights from and the day set built
     * from them, so the two cannot disagree the way a hand-written pair can.
     * The auto-pick reads matchesData, not the day set, because a day set says
     * only that a night has a match — not whether it was ever played.
     */
    const onNights = (nights: Night[], overrides: Record<string, unknown> = {}) => {
      const rows = nights.map((night, i) => {
        const spec: Exclude<Night, string> = typeof night === 'string' ? { date: night } : night;
        const calledOff = spec.status !== undefined;
        return {
          id: `m${i}`,
          // Stored as a UTC instant: 6 PM Eastern on the league night.
          date: `${spec.date}T22:00:00.000Z`,
          iscompleted: !calledOff && (spec.played ?? true),
          status: spec.status ?? null,
        };
      });

      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        matchesData: rows,
        // Sorted the way useScheduleData sorts them: soonest and most recent first.
        upcomingMatches: rows
          .filter((row) => !row.iscompleted)
          .sort((a, b) => a.date.localeCompare(b.date)),
        completedMatches: rows
          .filter((row) => row.iscompleted)
          .sort((a, b) => b.date.localeCompare(a.date)),
        ...overrides,
      });
      mockUseMatchDates.mockReturnValue(new Set(rows.map((row) => row.date.slice(0, 10))));
    };

    it('falls back to the last night played when the upcoming Thursday is empty', () => {
      // Friday Sep 4. The guess is Thu Sep 10; the last night played is Thu Sep 3.
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-08-27', '2026-09-03']);

      renderPage();

      expect(asKey(selectedDate())).toBe('2026-09-03');
    });

    // On league night itself the upcoming schedule matters more than last
    // week's results: when tonight is not entered yet, open on the next
    // scheduled night instead of the last played one.
    it('prefers the next scheduled night over last week on a Thursday', () => {
      // Thursday Sep 10. Tonight is empty; last played is Sep 3, next
      // scheduled is Sep 17.
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 10, 9, 0));
      onNights(['2026-09-03', { date: '2026-09-17', played: false }]);

      renderPage();

      expect(asKey(selectedDate())).toBe('2026-09-17');
    });

    it('stays on tonight when tonight has matches', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 10, 9, 0));
      onNights(['2026-09-03', { date: '2026-09-10', played: false }]);

      renderPage();

      expect(asKey(selectedDate())).toBe('2026-09-10');
    });

    // Tonight's timeslots are posted before any match row exists. The page must
    // stay on tonight rather than falling back to last week's results.
    it('stays on tonight when only tonight timeslots are posted', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 10, 9, 0));
      onNights(['2026-09-03']);
      mockUseTimeslotDates.mockReturnValue({
        timeslotDates: ['2026-09-10', '2026-09-03'],
        isLoading: false,
        error: null,
      });

      renderPage();

      expect(asKey(selectedDate())).toBe('2026-09-10');
    });

    // No matches anywhere ahead; the newest posted timeslot night wins.
    it('opens on the newest posted timeslot night when no match night fits', () => {
      // Saturday Sep 12. Slots posted for Sep 10, no matches at all.
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 12, 9, 0));
      onNights([]);
      mockUseTimeslotDates.mockReturnValue({
        timeslotDates: ['2026-09-10', '2026-09-03'],
        isLoading: false,
        error: null,
      });

      renderPage();

      expect(asKey(selectedDate())).toBe('2026-09-10');
    });

    it('keeps the upcoming Thursday when it does have matches', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-09-03', { date: '2026-09-10', played: false }]);

      renderPage();

      expect(asKey(selectedDate())).toBe('2026-09-10');
    });

    // UX audit SC-04: the night is in the address now, and a named night must
    // survive the SC-01 "open on a night with something on it" correction.
    it('opens on the night the address names', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-08-27', '2026-09-03']);

      renderPage('/schedule?date=2026-08-27');

      expect(asKey(selectedDate())).toBe('2026-08-27');
    });

    it('keeps an empty night the address names rather than correcting it', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-08-27', '2026-09-03']);

      // Nothing is on that night, but it was asked for by name.
      renderPage('/schedule?date=2026-09-17');

      expect(asKey(selectedDate())).toBe('2026-09-17');
    });

    it('still corrects the guess when the address names no night', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-08-27', '2026-09-03']);

      renderPage('/schedule?q=amigos');

      expect(asKey(selectedDate())).toBe('2026-09-03');
    });

    it('uses the next scheduled night before a season has been played', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 5, 1, 9, 0));
      onNights([
        { date: '2026-06-18', played: false },
        { date: '2026-06-25', played: false },
      ]);

      renderPage();

      expect(asKey(selectedDate())).toBe('2026-06-18');
    });

    it('leaves the date alone while the matches are still loading', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-09-03'], { matchesLoading: true });

      renderPage();

      // Still the pre-data guess, Thu Sep 10.
      expect(asKey(selectedDate())).toBe('2026-09-10');
    });

    it('leaves the guess alone when the read failed, and picks after a retry', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-09-03'], {
        // A first load that failed has no data at all.
        matchesData: undefined,
        matchesError: true,
        matchesErrorMessage: 'boom',
      });

      const { rerender } = renderPage();

      // A failed read is not an empty season, so the guess stands...
      expect(asKey(selectedDate())).toBe('2026-09-10');

      // ...and a successful retry still gets to choose.
      onNights(['2026-09-03']);
      rerender(scheduleTree());

      expect(asKey(selectedDate())).toBe('2026-09-03');
    });

    // The same rule as the matches read, which this effect already follows: an
    // empty list from a failed read is not a night with no slots posted. Read
    // as one on league night, it opened the page on last week — the wrong
    // night, and a blank one, on the evening the slots were there to be seen.
    it('leaves the guess alone when the timeslots read failed, and picks after a retry', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 10, 9, 0)); // Thursday 10 September 2026
      onNights(['2026-09-03']);
      mockUseTimeslotDates.mockReturnValue({
        timeslotDates: [],
        isLoading: false,
        error: 'boom',
      });

      const { rerender } = renderPage();

      // Tonight, which is the guess, rather than last Thursday.
      expect(asKey(selectedDate())).toBe('2026-09-10');

      // ...and once the read succeeds, an empty list really does mean empty.
      mockUseTimeslotDates.mockReturnValue({ timeslotDates: [], isLoading: false, error: null });
      rerender(scheduleTree());

      expect(asKey(selectedDate())).toBe('2026-09-03');
    });

    // With no posted nights to read, the matches still say where last night was.
    it('opens on the last night played when the timeslots read failed on another day', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-08-27', '2026-09-03']);
      mockUseTimeslotDates.mockReturnValue({ timeslotDates: [], isLoading: false, error: 'boom' });

      renderPage();

      expect(asKey(selectedDate())).toBe('2026-09-03');
    });

    // The guess is an empty Thursday: its "Nothing scheduled" must not show.
    it('keeps the loading view until it can tell which night to open on', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      onNights(['2026-09-03']);
      mockUseTimeslotDates.mockReturnValue({ timeslotDates: [], isLoading: true, error: null });
      const { rerender } = renderPage();
      expect(screen.getByText('Loading schedule...')).toBeInTheDocument();
      expect(mockUseScheduleTabs.mock.calls.at(-1)?.[0]).toMatchObject({ ready: false });

      mockUseTimeslotDates.mockReturnValue({ timeslotDates: [], isLoading: false, error: null });
      rerender(scheduleTree());

      expect(screen.queryByText('Loading schedule...')).not.toBeInTheDocument();
      expect(asKey(selectedDate())).toBe('2026-09-03');
    });

    it('does not wait for the posted nights when tonight has matches', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 10, 19, 0));
      onNights([{ date: '2026-09-10', played: false }]);
      mockUseTimeslotDates.mockReturnValue({ timeslotDates: [], isLoading: true, error: null });

      renderPage();

      expect(screen.queryByText('Loading schedule...')).not.toBeInTheDocument();
      expect(asKey(selectedDate())).toBe('2026-09-10');
    });

    // The Schedule link in the menu, pressed while the page is open. It used to
    // land on the raw next Thursday, an empty night on most days.
    describe('the Schedule link, while the page is open', () => {
      const tabCall = () => mockUseScheduleTabs.mock.calls.at(-1)?.[0];

      beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
        onNights(['2026-08-27', '2026-09-03']);
      });

      it.each(['/schedule', '/schedule?date=2026-08-27', '/schedule?date=2026-09-03'])(
        'opens the night a fresh visit opens, after a visit to %s',
        (path) => {
          renderPage(path);
          const firstVisit = tabCall().visit;
          mockUseMatchTimeslots.mockClear();

          fireEvent.click(screen.getByText('Schedule link'));

          expect(asKey(selectedDate())).toBe('2026-09-03');
          expect(tabCall()).toMatchObject({ nightKey: '2026-09-03', pickedByHand: false });
          expect(tabCall().visit).not.toBe(firstVisit);
          // The empty Thursday (Sep 10) was never on screen on the way.
          const seen = mockUseMatchTimeslots.mock.calls.map(([date]) => asKey(date));
          expect(seen).not.toContain('2026-09-10');
        }
      );

      it('does so after a pick by hand, and leaves the next pick alone', () => {
        renderPage();
        const pick = () => fireEvent.click(screen.getByRole('button', { name: 'Pick Dec 24' }));
        pick();
        expect(asKey(selectedDate())).toBe('2026-12-24');

        fireEvent.click(screen.getByText('Schedule link'));
        expect(asKey(selectedDate())).toBe('2026-09-03');

        pick();
        expect(asKey(selectedDate())).toBe('2026-12-24');
        expect(tabCall()).toMatchObject({ pickedByHand: true });
      });

      it('picks the night when the matches arrive, if they were still loading', () => {
        const path = '/schedule?date=2026-08-27';
        onNights(['2026-09-03'], { matchesLoading: true, matchesData: undefined });
        const { rerender } = renderPage(path);
        fireEvent.click(screen.getByText('Schedule link'));

        onNights(['2026-08-27', '2026-09-03']);
        rerender(scheduleTree(path));

        expect(asKey(selectedDate())).toBe('2026-09-03');
      });
    });

    // The auto-pick used to read every night that had a match, called-off ones
    // included, so a night whose matches were all canceled counted as a night
    // played and as a night still to come. It is neither.
    describe('a night whose matches were all called off', () => {
      it('is not the last night played, the morning after', () => {
        // Friday Sep 4. Thursday Sep 3 was called off; Aug 27 was played.
        vi.useFakeTimers();
        vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
        onNights(['2026-08-27', { date: '2026-09-03', status: 'canceled' }]);

        renderPage();

        expect(asKey(selectedDate())).toBe('2026-08-27');
      });

      it('is not the next night scheduled, on a league night', () => {
        // Thursday Sep 10, nothing on tonight. Sep 17 is called off, so the
        // page falls back to the last night played rather than opening on it.
        vi.useFakeTimers();
        vi.setSystemTime(getLeagueTimeUtc(2026, 9, 10, 9, 0));
        onNights(['2026-09-03', { date: '2026-09-17', status: 'canceled' }]);

        renderPage();

        expect(asKey(selectedDate())).toBe('2026-09-03');
      });

      it('is skipped when it was postponed rather than canceled', () => {
        vi.useFakeTimers();
        vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
        onNights(['2026-08-27', { date: '2026-09-03', status: 'postponed' }]);

        renderPage();

        expect(asKey(selectedDate())).toBe('2026-08-27');
      });

      // One called-off match does not call off the night.
      it('still counts when one of its matches was played', () => {
        vi.useFakeTimers();
        vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
        onNights(['2026-08-27', { date: '2026-09-03', status: 'canceled' }, '2026-09-03']);

        renderPage();

        expect(asKey(selectedDate())).toBe('2026-09-03');
      });

      // A night that was called off but whose slots were posted is still a real
      // night, so the timeslot fallback may land there. That is the page saying
      // "something was arranged here", not "this was played".
      it('can still be reached through its posted timeslots', () => {
        vi.useFakeTimers();
        vi.setSystemTime(getLeagueTimeUtc(2026, 9, 12, 9, 0));
        onNights([{ date: '2026-09-10', status: 'canceled' }]);
        mockUseTimeslotDates.mockReturnValue({
          timeslotDates: ['2026-09-10'],
          isLoading: false,
          error: null,
        });

        renderPage();

        expect(asKey(selectedDate())).toBe('2026-09-10');
      });
    });

    // SC-05: useScheduleData rebuilds its arrays on every render. An effect that
    // depended on them while setting state would loop forever.
    it('settles instead of re-rendering forever', () => {
      vi.useFakeTimers();
      vi.setSystemTime(getLeagueTimeUtc(2026, 9, 4, 9, 0));
      // The query data keeps one identity, as react-query's does.
      const matchesData = [{ id: 'm0', date: '2026-09-03', iscompleted: true, status: null }];
      mockUseScheduleData.mockImplementation(() => ({
        matchesData,
        matchesLoading: false,
        // Fresh array identities every call, as the real hook produces.
        upcomingMatches: [],
        completedMatches: [],
      }));
      mockUseMatchDates.mockReturnValue(new Set(['2026-09-03']));

      renderPage();

      expect(mockUseMatchTimeslots.mock.calls.length).toBeLessThan(10);
    });

    // Doug, 2026-12: league nights are Eastern for every viewer. At 9 PM
    // Eastern on a Thursday a phone in UTC or Tokyo already reads Friday; it
    // must still open on tonight, not fall back to last week's results.
    describe.each(['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'])(
      'on a device in %s',
      (zone) => {
        const originalTz = process.env.TZ;
        beforeAll(() => {
          process.env.TZ = zone;
        });
        afterAll(() => {
          if (originalTz === undefined) delete process.env.TZ;
          else process.env.TZ = originalTz;
        });

        it('opens on tonight at 9 PM Eastern on league night', () => {
          vi.useFakeTimers();
          vi.setSystemTime(getLeagueTimeUtc(2026, 12, 17, 21, 0));
          onNights(['2026-12-10', { date: '2026-12-17', played: false }]);

          renderPage();

          expect(asKey(selectedDate())).toBe('2026-12-17');
        });

        it('opens on last night results the morning after, Eastern', () => {
          vi.useFakeTimers();
          vi.setSystemTime(getLeagueTimeUtc(2026, 12, 18, 9, 0));
          onNights(['2026-12-10', '2026-12-17']);

          renderPage();

          expect(asKey(selectedDate())).toBe('2026-12-17');
        });
      }
    );
  });

  // UX audit SC-04: Home's "my match" row links to /schedule?date=...#match-<id>.
  describe('a link naming one match', () => {
    it('scrolls to the card once the matches have arrived', () => {
      const scrollIntoView = vi.fn();
      vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(scrollIntoView);
      const card = document.createElement('div');
      card.id = 'match-m1';
      document.body.appendChild(card);

      renderPage('/schedule?date=2026-09-03#match-m1');

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      card.remove();
    });

    // Back from the team page lands on the same #match- entry. The reader's own
    // scroll position is restored then; scrolling to the card again would fight it.
    it('leaves the scroll to the restored position when the reader comes Back', () => {
      const scrollIntoView = vi.fn();
      vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(scrollIntoView);
      const card = document.createElement('div');
      card.id = 'match-m1';
      document.body.appendChild(card);
      const queryClient = createTestQueryClient();
      testQueryClients.push(queryClient);

      // The second entry is one this visit made (its key is not 'default'),
      // and the router opens it as a POP, as Back does.
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter
            initialEntries={['/', '/schedule?date=2026-09-03#match-m1']}
            initialIndex={1}
          >
            <Schedule />
          </MemoryRouter>
        </QueryClientProvider>
      );

      expect(scrollIntoView).not.toHaveBeenCalled();
      card.remove();
    });

    // The match may be on the other tab, or on a night the link did not name.
    // Forcing a tab change would fight the page's own choice of tab.
    it('does nothing when the card is not on the page', () => {
      const scrollIntoView = vi.fn();
      vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(scrollIntoView);

      renderPage('/schedule?date=2026-09-03#match-not-here');

      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
  // UX audit SC-02: the page carried a date and a free-text search and nothing
  // else, so a player had to know the night or type their team's name.
  describe('filters', () => {
    const compVsComp = matchIn(
      'm1',
      { teamId: 't1', divisionId: 'div-comp-hi', name: 'Alpha' },
      { teamId: 't2', divisionId: 'div-comp-lo', name: 'Bravo' }
    );
    const intVsInt = matchIn(
      'm2',
      { teamId: 't3', divisionId: 'div-int', name: 'Charlie' },
      { teamId: 't4', divisionId: 'div-int', name: 'Delta' }
    );
    const crossDivision = matchIn(
      'm3',
      { teamId: 't5', divisionId: 'div-comp-hi', name: 'Echo' },
      { teamId: 't6', divisionId: 'div-int', name: 'Foxtrot' }
    );

    const withMatches = () =>
      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        upcomingMatches: [compVsComp, intVsInt, crossDivision],
      });

    it('offers one chip per display division, not one per real division', () => {
      withMatches();
      renderPage();
      openFilters();

      // Competitive High and Competitive Low are one chip.
      expect(screen.getByRole('button', { name: /\(Competitive\)$/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /\(Intermediate\)$/ })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Competitive High' })).not.toBeInTheDocument();
    });

    it('narrows the week to one division in one tap', () => {
      withMatches();
      renderPage();
      openFilters();

      fireEvent.click(screen.getByRole('button', { name: /\(Intermediate\)$/ }));

      // The all-Intermediate match and the cross-division one.
      expect(screen.getByText('Showing 2 matches')).toBeInTheDocument();
      // A division alone stays on the one night.
      expect(screen.getByText('Nights listed: one night')).toBeInTheDocument();
    });

    it('keeps a cross-division match under either chip', () => {
      mockUseScheduleData.mockReturnValue({
        ...baseScheduleData,
        upcomingMatches: [crossDivision],
      });
      renderPage();
      openFilters();

      fireEvent.click(screen.getByRole('button', { name: /\(Competitive\)$/ }));
      expect(screen.getByText('Showing 1 matches')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /\(Intermediate\)$/ }));
      expect(screen.getByText('Showing 1 matches')).toBeInTheDocument();
    });

    it('marks the chosen chip as pressed', () => {
      withMatches();
      renderPage();
      openFilters();

      fireEvent.click(screen.getByRole('button', { name: /\(Intermediate\)$/ }));

      expect(screen.getByRole('button', { name: /\(Intermediate\)$/ })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('opens on the division the address names', () => {
      withMatches();
      renderPage('/schedule?division=intermediate');
      openFilters();

      expect(screen.getByText('Showing 2 matches')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /\(Intermediate\)$/ })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });

    it('shows everything when the address names a division the league does not have', () => {
      withMatches();
      renderPage('/schedule?division=hyperbolic');
      openFilters();

      expect(screen.getByText('Showing 3 matches')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('hides My team from a visitor with no approved team', () => {
      withMatches();
      renderPage();
      openFilters();

      expect(screen.queryByRole('button', { name: /my team/i })).not.toBeInTheDocument();
    });

    it('hides My team while a membership is still waiting for approval', () => {
      withMatches();
      mockUseTeamMembership.mockReturnValue({
        activeMembership: { team_id: 't3', is_approved: false },
      });
      renderPage();
      openFilters();

      expect(screen.queryByRole('button', { name: /my team/i })).not.toBeInTheDocument();
    });

    it('narrows the week to a member own matches in one tap', () => {
      withMatches();
      mockUseTeamMembership.mockReturnValue({
        activeMembership: { team_id: 't3', is_approved: true },
      });
      renderPage();
      openFilters();

      fireEvent.click(screen.getByRole('button', { name: /my team/i }));

      expect(screen.getByText('Showing 1 matches')).toBeInTheDocument();
      expect(screen.getByText('Nights listed: every night')).toBeInTheDocument();
    });

    it('combines a division chip with the search box', () => {
      withMatches();
      renderPage();
      openFilters();

      fireEvent.click(screen.getByRole('button', { name: /\(Competitive\)$/ }));
      // Only the first match carries this word.
      searchFor('alpha');

      expect(screen.getByText('Showing 1 matches')).toBeInTheDocument();
    });

    it('narrows the timeslots tab by the same chip', () => {
      mockUseMatchTimeslots.mockReturnValue({
        timeslots: [],
        groupedTimeslots: {
          '6:30 PM': [
            { id: 'ts1', team_id: 't1', teams: { divisionName: 'Competitive High' } },
            { id: 'ts2', team_id: 't3', teams: { divisionName: 'Intermediate' } },
          ],
        },
        isLoading: false,
      });
      renderPage();
      openFilters();

      expect(screen.getByText('Timeslot rows: 2')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /\(Intermediate\)$/ }));

      expect(screen.getByText('Timeslot rows: 1')).toBeInTheDocument();
    });

    it('tells the page a filter is on, and clears back to everything', () => {
      withMatches();
      renderPage();
      openFilters();

      fireEvent.click(screen.getByRole('button', { name: /\(Intermediate\)$/ }));
      expect(screen.getByText('Filters on: yes')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Clear filters'));

      expect(screen.getByText('Filters on: no')).toBeInTheDocument();
      expect(screen.getByText('Showing 3 matches')).toBeInTheDocument();
    });
  });
});
