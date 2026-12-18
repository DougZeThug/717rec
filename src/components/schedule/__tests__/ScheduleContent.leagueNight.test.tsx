import { render, screen } from '@testing-library/react';
import { format } from 'date-fns';
import React from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';
import { leagueDayDate } from '@/utils/leagueNight';

const mockIsMobile = vi.hoisted(() => vi.fn(() => false));

vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => mockIsMobile(),
}));

vi.mock('@/hooks/live-scoring/useLiveScoredMatchIds', () => ({
  useLiveScoredMatchIds: () => ({ liveScoredIds: new Set<string>(), isLoading: false }),
}));

// Each night prints its day key, its match count and whether it is "today".
vi.mock('../DateMatchGroup', () => ({
  default: ({
    date,
    matches,
    isCurrentDay,
  }: {
    date: Date;
    matches: Match[];
    isCurrentDay: boolean;
  }) => (
    <div data-testid="night">
      {`${format(date, 'yyyy-MM-dd')}:${matches.length}:${isCurrentDay ? 'open' : 'closed'}`}
    </div>
  ),
}));

vi.mock('../SwipeableDateGroups', () => ({
  default: ({
    groupedMatches,
    activeIndex,
  }: {
    groupedMatches: Array<{ date: Date }>;
    activeIndex: number;
  }) => (
    <div data-testid="carousel-night">
      {groupedMatches[activeIndex] ? format(groupedMatches[activeIndex].date, 'yyyy-MM-dd') : ''}
    </div>
  ),
}));

vi.mock('../TimeslotGrouping', () => ({
  default: () => <div />,
}));

import ScheduleContent from '../ScheduleContent';

// Nights group by league night (America/New_York) for every viewer. Node reads
// process.env.TZ again whenever it changes.
const ZONES = ['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'];

const game = (id: string, date: string): Match => ({
  id,
  team1Id: 't1',
  team2Id: 't2',
  date,
  iscompleted: false,
});

// Thursday 17 Dec 2026: 6:30 PM and 9:00 PM Eastern (the 9 PM game is stored
// on Friday in UTC). Then the 9 PM game a week later.
const MATCHES = [
  game('early', '2026-12-17T23:30:00.000Z'),
  game('late', '2026-12-18T02:00:00.000Z'),
  game('next-week', '2026-12-25T02:00:00.000Z'),
];

const renderContent = (selectedDate: Date) =>
  render(
    <ScheduleContent
      activeTab="upcoming"
      setActiveTab={vi.fn()}
      filteredMatches={MATCHES}
      teams={[]}
      selectedDate={selectedDate}
      groupedTimeslots={{}}
      timeslotsLoading={false}
    />
  );

describe.each(ZONES)('schedule nights on a device in %s', (zone) => {
  const originalTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = zone;
  });
  afterAll(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });
  beforeEach(() => {
    mockIsMobile.mockReturnValue(false);
    // 9:30 PM Eastern on the Thursday: Friday already in UTC and Tokyo.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T02:30:00.000Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('puts the 9 PM game under Thursday with the 6:30 PM game, and marks Thursday as today', () => {
    // A night picked on the strip that has no games, so only "today" opens a night.
    renderContent(leagueDayDate('2026-12-10'));

    expect(screen.getAllByTestId('night').map((night) => night.textContent)).toEqual([
      '2026-12-17:2:open',
      '2026-12-24:1:closed',
    ]);
  });

  it('opens the phone carousel on tonight, not on next week', () => {
    mockIsMobile.mockReturnValue(true);
    renderContent(leagueDayDate('2026-12-10'));

    expect(screen.getByTestId('carousel-night')).toHaveTextContent('2026-12-17');
  });
});
