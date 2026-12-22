import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';
import { getLeagueTimeUtc } from '@/utils/timezone';

// The page with its real list: what the reader sees on an empty night when the
// next night has posted timeslots and its matches do not exist yet.
const mockMatches = vi.hoisted(() => vi.fn<() => Match[]>());

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/hooks/useScheduleData', () => ({
  useScheduleData: () => {
    const matchesData = mockMatches();
    return {
      matchesData,
      matchesLoading: false,
      upcomingMatches: matchesData.filter((match) => !match.iscompleted),
      completedMatches: matchesData.filter((match) => match.iscompleted),
    };
  },
}));
vi.mock('@/hooks/useMatchTimeslots', () => ({
  useMatchTimeslots: () => ({ timeslots: [], groupedTimeslots: {}, isLoading: false }),
}));
vi.mock('@/hooks/useTimeslotDates', () => ({
  useTimeslotDates: () => ({
    timeslotDates: ['2026-12-24', '2026-12-17'],
    isLoading: false,
    error: null,
  }),
}));
vi.mock('@/hooks/live-scoring/useLiveScoredMatchIds', () => ({
  useLiveScoredMatchIds: () => ({ liveScoredIds: new Set() }),
}));
vi.mock('@/hooks/teams', () => ({ useTeamsQuery: () => ({ data: [], isLoading: false }) }));
vi.mock('@/hooks/useDivisions', () => ({
  useDivisions: () => ({ divisions: [], isLoading: false, error: null }),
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
vi.mock('@/components/schedule/YourNight', () => ({ default: () => null }));

import Schedule from '../Schedule';

const matchOn = (day: number, overrides: Partial<Match>): Match => ({
  id: `dec-${day}`,
  team1Id: 'a',
  team2Id: 'b',
  date: getLeagueTimeUtc(2026, 12, day, 19, 0).toISOString(),
  ...overrides,
});
const lastWeek = matchOn(17, { iscompleted: true });

const openTuesday = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/schedule?date=2026-12-22']}>
        <Schedule />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('Schedule on an empty night, before the next night has matches', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // Tuesday Dec 22. The league plays on Thursday Dec 24.
    vi.setSystemTime(getLeagueTimeUtc(2026, 12, 22, 9, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('names the night with posted timeslots, and goes there', () => {
    mockMatches.mockReturnValue([lastWeek]);
    openTuesday();

    expect(screen.getByText('Nothing scheduled for TUE 12.22.26')).toBeInTheDocument();
    expect(screen.getByText('The next league night is THU 12.24.26.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go to THU 12.24.26' }));
    expect(screen.queryByText('Nothing scheduled for TUE 12.22.26')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Thursday, December 24' })).toBeInTheDocument();
  });

  it('names no night when the matches of the posted one are called off', () => {
    mockMatches.mockReturnValue([lastWeek, matchOn(24, { status: 'canceled' })]);
    openTuesday();

    expect(screen.getByText('No more league nights are on the schedule yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Go to/ })).not.toBeInTheDocument();
  });
});
