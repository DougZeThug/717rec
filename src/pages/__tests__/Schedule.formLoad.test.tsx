import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The admin's match form downloads on first open. Here the download fails (a
// dropped signal at the venue).
vi.mock('@/components/schedule/MatchFormDialog', () => {
  throw new TypeError('Failed to fetch dynamically imported module: /assets/MatchFormDialog.js');
});

const mockUseMatchManagement = vi.hoisted(() => vi.fn());

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/hooks/useScheduleData', () => ({
  useScheduleData: () => ({
    matchesData: [],
    matchesLoading: false,
    upcomingMatches: [],
    completedMatches: [],
  }),
}));
vi.mock('@/hooks/useMatchDates', () => ({ useMatchDates: () => new Set() }));
vi.mock('@/hooks/useMatchTimeslots', () => ({
  useMatchTimeslots: () => ({ timeslots: [], groupedTimeslots: {}, isLoading: false }),
}));
vi.mock('@/hooks/useTimeslotDates', () => ({
  useTimeslotDates: () => ({ timeslotDates: [], isLoading: false, error: null }),
}));
vi.mock('@/hooks/useScheduleTabs', () => ({
  useScheduleTabs: () => ({ activeTab: 'upcoming', handleTabChange: vi.fn() }),
}));
vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: () => ({ data: [], isLoading: false }),
}));
vi.mock('@/hooks/useMatchManagement', () => ({
  useMatchManagement: () => mockUseMatchManagement(),
}));
vi.mock('@/hooks/useDivisions', () => ({
  useDivisions: () => ({ divisions: [], isLoading: false, error: null }),
}));
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: null, authInitialized: true }),
}));
vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => ({ activeMembership: null }),
}));
vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => ({ data: null }),
  usePlayoffActiveSeason: () => ({ data: null }),
}));
vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/schedule/ScheduleHeader', () => ({ default: () => null }));
vi.mock('@/components/schedule/ScheduleContent', () => ({
  default: () => <p>Schedule list</p>,
}));

import Schedule from '../Schedule';

describe('Schedule when the match form does not download', () => {
  beforeEach(() => {
    // React logs the error the form's boundary catches. That failure is the point.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says so, keeps the schedule, and closes the form on Close', async () => {
    const setIsFormOpen = vi.fn();
    mockUseMatchManagement.mockReturnValue({
      matches: [],
      editingMatch: null,
      isFormOpen: true,
      deleteMatchId: null,
      isDeleting: false,
      isUpdating: false,
      isCreating: false,
      setEditingMatch: vi.fn(),
      setIsFormOpen,
      setDeleteMatchId: vi.fn(),
      handleCreateMatch: vi.fn(),
      handleUpdateMatch: vi.fn(),
      handleDeleteMatch: vi.fn(),
    });
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/schedule']}>
          <Schedule />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('The match form didn’t load.');
    expect(screen.getByText('Schedule list')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(setIsFormOpen).toHaveBeenCalledWith(false);
  });
});
