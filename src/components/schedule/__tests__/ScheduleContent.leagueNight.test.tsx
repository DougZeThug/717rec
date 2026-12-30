import { render, screen } from '@testing-library/react';
import { format } from 'date-fns';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';
import { leagueDayDate } from '@/utils/leagueNight';
import { countNight } from '@/utils/schedule/leagueNights';

import ScheduleContent from '../ScheduleContent';

const liveProgress = vi.hoisted(() => ({ byId: new Map<string, unknown>() }));

vi.mock('@/hooks/live-scoring/useLiveProgress', () => ({
  useLiveProgress: () => liveProgress.byId,
  useLiveProgressCheck: (ids: string[]) => ({
    liveProgress: liveProgress.byId,
    failedCheck: null,
    checkedIds: new Set(ids),
    isKnown: true,
  }),
}));

vi.mock('@/hooks/live-scoring/useLiveScoredMatchIds', () => ({
  useLiveScoredMatchIds: () => ({ liveScoredIds: new Set<string>(), isLoading: false }),
}));

vi.mock('../TimeSlotList', () => ({
  default: ({ matches }: { matches: Match[] }) => (
    <div data-testid="night-list">{matches.map((match) => match.id).join(' ')}</div>
  ),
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

const renderNight = (nightKey: string, showAllNights = false) =>
  render(
    <ScheduleContent
      activeTab="upcoming"
      setActiveTab={vi.fn()}
      toolbar={null}
      filteredMatches={MATCHES}
      selectedDate={leagueDayDate(nightKey)}
      night={countNight(MATCHES, nightKey)}
      outlook="toCome"
      knowsAllNights
      showAllNights={showAllNights}
      groupedTimeslots={{}}
      timeslotsLoading={false}
      hasAnyTimeslots={false}
      onDateSelect={vi.fn()}
      onOpenNight={vi.fn()}
      onClear={vi.fn()}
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
    // 9:30 PM Eastern on the Thursday: Friday already in UTC and Tokyo.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T02:30:00.000Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('puts the 9 PM game under Thursday with the 6:30 PM game', () => {
    renderNight('2026-12-17');

    expect(screen.getByTestId('night-list')).toHaveTextContent(/^early late$/);
  });

  it('does the same in the list of every night, and marks Thursday as today', () => {
    // A picked night with no games, so only "today" opens a night.
    renderNight('2026-12-10', true);

    expect(screen.getAllByTestId('night').map((night) => night.textContent)).toEqual([
      '2026-12-17:2:open',
      '2026-12-24:1:closed',
    ]);
  });
});
