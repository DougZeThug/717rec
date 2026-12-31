import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getLeagueTimeUtc } from '@/utils/timezone';

// The real page over fake reads: what it says when the active season has no
// matches, or there is no active season at all.
const reads = vi.hoisted(() => ({
  active: vi.fn(),
  playoffs: vi.fn(),
  matches: vi.fn(),
  posted: vi.fn(),
  slots: vi.fn(),
}));
const mockMembership = vi.hoisted(() => vi.fn());

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/services/seasons/SeasonQueryService', () => ({
  SeasonQueryService: {
    fetchActiveSeason: reads.active,
    fetchPlayoffActiveSeason: reads.playoffs,
    fetchHistoricalSeasons: () => Promise.resolve([]),
  },
}));
vi.mock('@/services/matches/MatchReadService', () => ({
  fetchScheduleMatches: reads.matches,
  fetchMatchTimeslots: reads.slots,
}));
vi.mock('@/services/timeslots/TimeslotService', () => ({
  TimeslotService: { fetchTimeslotDates: reads.posted },
}));
vi.mock('@/hooks/live-scoring/useLiveScoredMatchIds', () => ({
  useLiveScoredMatchIds: () => ({ liveScoredIds: new Set() }),
}));
vi.mock('@/hooks/teams', () => ({ useTeamsQuery: () => ({ data: [], isLoading: false }) }));
vi.mock('@/hooks/useMatchManagement', () => ({
  useMatchManagement: () => ({ editingMatch: null, isFormOpen: false, deleteMatchId: null }),
}));
vi.mock('@/hooks/useDivisions', () => ({
  useDivisions: () => ({ divisions: [], isLoading: false, error: null }),
}));
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: { id: 'u1' }, authInitialized: true }),
}));
vi.mock('@/hooks/useTeamMembership', () => ({ useTeamMembership: () => mockMembership() }));
vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false, isLoading: false }),
}));
vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import Schedule from '../Schedule';

const NOV_12 = '2026-11-12';
const NOV_19 = '2026-11-19';
const FALL = { start_date: '2026-08-20' };
const WINTER = { start_date: '2027-01-07' };

const slotRow = (name: string) => ({
  id: name,
  match_date: NOV_19,
  timeslot: '6:30 PM',
  team_id: name,
  teams: { id: name, name },
});

/** A `matches` row that is still to be played. */
const matchRow = (night: string) => ({
  id: `match ${night}`,
  team1_id: 'a',
  team2_id: 'b',
  team1: { id: 'a', name: 'Air Mail' },
  team2: { id: 'b', name: 'Bag Bandits' },
  date: `${night}T23:30:00.000Z`,
  iscompleted: false,
});

const leagueNoon = (year: number, month: number, day: number) =>
  getLeagueTimeUtc(year, month, day, 12, 0);

const openSchedule = async (address = '/schedule') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]}>
        <Schedule />
      </MemoryRouter>
    </QueryClientProvider>
  );
  // Let the reads that answer at once arrive.
  await screen.findByRole('tab', { name: 'Timeslots' });
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
};

const openTab = (name: string) =>
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0 });

const noticeTitles = () =>
  ['Playoffs are on', 'Between seasons'].filter((name) => screen.queryByRole('heading', { name }));

describe('Schedule when the season on screen has no matches', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // Tuesday Dec 22: the state of the league on the day this was written.
    vi.setSystemTime(leagueNoon(2026, 12, 22));
    sessionStorage.clear();
    window.history.replaceState(null, '');
    reads.active.mockResolvedValue(null);
    reads.playoffs.mockResolvedValue(null);
    reads.matches.mockResolvedValue([]);
    reads.posted.mockResolvedValue([NOV_19, NOV_12]);
    reads.slots.mockImplementation((night: string) =>
      Promise.resolve([NOV_12, NOV_19].includes(night) ? [slotRow('Wolves')] : [])
    );
    mockMembership.mockReturnValue({ activeMembership: null, isFetching: false });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('leads with the next season between seasons, and keeps the old times one tap away', async () => {
    await openSchedule();

    const date = screen.getByRole('heading', { name: 'Thursday, January 7' });
    expect(date).toHaveTextContent('THU JAN 7');
    expect(screen.getByText('Next season starts at Marion Court')).toBeInTheDocument();
    expect(noticeTitles()).toEqual(['Between seasons']);
    // The past night has its own name here, and none of its times or teams.
    for (const tab of ['Timeslots', 'Upcoming', 'Completed']) {
      openTab(tab);
      expect(
        screen.getByRole('heading', { name: 'Last league night · Nov 19' })
      ).toBeInTheDocument();
      expect(screen.queryByText(/6:30 PM|Wolves|Nothing scheduled|posted/)).not.toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole('button', { name: 'See November 19 timeslots' }));
    const oldNight = await screen.findByRole('heading', { name: 'Thursday, November 19' });
    expect(oldNight).toHaveFocus();
    expect(screen.getByText('Last league night')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Timeslots' })).toHaveAttribute('aria-selected', 'true');
    expect((await screen.findAllByText('Wolves')).length).toBeGreaterThan(0);

    // The right arrow is the way back.
    fireEvent.click(
      screen.getByRole('button', { name: /^Next league night, Thursday, January 7/ })
    );
    expect(screen.getByRole('heading', { name: 'Thursday, January 7' })).toBeInTheDocument();
  });

  it('opens on a night that is posted, with its own times', async () => {
    reads.posted.mockResolvedValue(['2027-01-07', NOV_19]);
    reads.slots.mockImplementation((night: string) =>
      Promise.resolve(night === '2027-01-07' ? [slotRow('Foxes')] : [slotRow('Wolves')])
    );
    await openSchedule();

    expect(screen.getByRole('heading', { name: 'Thursday, January 7' })).toBeInTheDocument();
    expect(screen.getByText('Next league night')).toBeInTheDocument();
    expect(screen.getAllByText('Foxes').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Last league night/)).not.toBeInTheDocument();
  });

  it('says "Tonight" on the first night itself once its times are posted', async () => {
    vi.setSystemTime(leagueNoon(2027, 1, 7));
    reads.posted.mockResolvedValue(['2027-01-07', NOV_19]);
    reads.slots.mockResolvedValue([slotRow('Foxes')]);
    await openSchedule();

    expect(screen.getByText('Tonight')).toBeInTheDocument();
    expect(screen.queryByText(/Next season starts/)).not.toBeInTheDocument();
  });

  it.each([
    ['the next start is not known', () => vi.setSystemTime(leagueNoon(2027, 1, 9))],
    ['the season could not be read', () => reads.active.mockRejectedValue(new Error('boom'))],
    ['the playoffs run', () => reads.playoffs.mockResolvedValue(FALL)],
  ])('opens on the last posted night and announces nothing when %s', async (_why, arrange) => {
    arrange();
    await openSchedule();

    expect(
      await screen.findByRole('heading', { name: 'Thursday, November 19' })
    ).toBeInTheDocument();
    expect(screen.queryByText(/next season starts/i)).not.toBeInTheDocument();
  });

  it('opens an old match link on the last posted night, not on the next season', async () => {
    await openSchedule('/schedule#match-an-old-one');

    expect(screen.getByRole('heading', { name: 'Thursday, November 19' })).toBeInTheDocument();
  });

  it('names the next start without a past night when the posted nights fail', async () => {
    reads.posted.mockRejectedValue(new Error('boom'));
    await openSchedule();

    expect(
      await screen.findByText('Next season starts at Marion Court', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Last league night|6:30 PM/)).not.toBeInTheDocument();
  }, 10_000);

  it('keeps a night the address names, and says when the next season starts', async () => {
    await openSchedule(`/schedule?date=${NOV_19}`);

    expect(screen.getByRole('heading', { name: 'Thursday, November 19' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Timeslots' })).toHaveAttribute('aria-selected', 'true');
    expect(noticeTitles()).toEqual(['Between seasons']);
    expect(screen.getByText('The next season starts Thursday, January 7.')).toBeInTheDocument();
    expect(screen.getAllByText('Wolves').length).toBeGreaterThan(0);
    expect(screen.queryByText('Match-ups are posted later.')).not.toBeInTheDocument();

    for (const tab of ['Upcoming', 'Completed']) {
      openTab(tab);
      expect(await screen.findByText('No results here for THU 11.19')).toBeInTheDocument();
      expect(noticeTitles()).toEqual(['Between seasons']);
    }
  });

  // Winter opens on January 7, and nobody has made it the active season yet.
  describe('with the timeslots of the next opening night posted', () => {
    const JAN_7 = '2027-01-07';

    beforeEach(() => {
      reads.posted.mockResolvedValue([JAN_7, NOV_19]);
      reads.slots.mockResolvedValue([slotRow('Wolves')]);
    });

    it.each([
      ['on that day', 7],
      ['the day before', 6],
    ])('says that its match-ups are still to come, %s', async (_when, day) => {
      vi.setSystemTime(leagueNoon(2027, 1, day));
      await openSchedule(`/schedule?date=${JAN_7}`);
      expect(screen.getByText('Match-ups are posted later.')).toBeInTheDocument();

      openTab('Upcoming');
      expect(screen.getByText('Match-ups for THU 01.07 are not posted yet')).toBeInTheDocument();
    });

    it('promises nothing for a night before it, or once that day is over', async () => {
      vi.setSystemTime(leagueNoon(2027, 1, 7));
      await openSchedule(`/schedule?date=${NOV_19}`);
      openTab('Upcoming');
      expect(await screen.findByText('No results here for THU 11.19')).toBeInTheDocument();
      cleanup();

      vi.setSystemTime(leagueNoon(2027, 1, 8));
      await openSchedule(`/schedule?date=${JAN_7}`);
      openTab('Upcoming');
      expect(await screen.findByText('No results here for THU 01.07')).toBeInTheDocument();
    });
  });

  it('says so on an empty night too, where no more nights are planned', async () => {
    await openSchedule('/schedule?date=2026-12-22');

    expect(screen.getByText('No more league nights are on the schedule yet.')).toBeInTheDocument();
  });

  describe('in the playoffs', () => {
    beforeEach(() => {
      vi.setSystemTime(leagueNoon(2026, 11, 12));
      reads.playoffs.mockResolvedValue(FALL);
      mockMembership.mockReturnValue({
        activeMembership: { team_id: 'Wolves', is_approved: true, team: { name: 'Wolves' } },
        isFetching: false,
      });
    });

    it('sends the reader and the member to the bracket on a playoff night', async () => {
      await openSchedule();

      expect(screen.getByRole('heading', { name: 'Thursday, November 12' })).toBeInTheDocument();
      expect(noticeTitles()).toEqual(['Playoffs are on']);
      expect(
        screen.getByText('Your slot: 6:30 PM. See the Playoffs page for your opponent.')
      ).toBeInTheDocument();
      expect(screen.queryByText(/posted later|not posted yet/)).not.toBeInTheDocument();

      openTab('Upcoming');
      expect(screen.getByText('No league matches on THU 11.12')).toBeInTheDocument();
    });

    it('does not say that no nights are left on a night with nothing', async () => {
      reads.posted.mockResolvedValue([]);
      await openSchedule('/schedule?date=2026-11-14');

      expect(screen.getByText('This night has no matches and no timeslots.')).toBeInTheDocument();
    });

    // The admin makes the next season active before the last one is finished.
    it('keeps the two apart when the next season is active already', async () => {
      reads.active.mockResolvedValue({ start_date: NOV_19 });
      await openSchedule(`/schedule?date=${NOV_19}`);
      expect(noticeTitles()).toEqual(['Playoffs are on']);
      expect(screen.getByText('Match-ups are posted later.')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /^Change date/ }));
      fireEvent.click(screen.getByRole('button', { name: /November 12/ }));
      openTab('Upcoming');
      expect(screen.getByText('No league matches on THU 11.12')).toBeInTheDocument();
    });

    it('sends nobody to a match-up once they were finalized tonight', async () => {
      reads.playoffs.mockResolvedValue(null);
      reads.posted.mockResolvedValue([NOV_12]);
      await openSchedule();

      expect(noticeTitles()).toEqual(['Between seasons']);
      expect(screen.getByText('Your slot: 6:30 PM.')).toBeInTheDocument();
      openTab('Upcoming');
      expect(await screen.findByText('No results here for THU 11.12')).toBeInTheDocument();
    });
  });

  describe('with the next season active before its first day', () => {
    beforeEach(() => {
      reads.active.mockResolvedValue(WINTER);
      reads.posted.mockResolvedValue([]);
    });

    it('names the first day of that season while nothing is posted', async () => {
      await openSchedule();

      expect(noticeTitles()).toEqual(['Between seasons']);
      expect(screen.getByText('The next season starts Thursday, January 7.')).toBeInTheDocument();
    });

    it('drops the notice once a night is posted', async () => {
      reads.posted.mockResolvedValue(['2027-01-07']);
      await openSchedule();

      expect(noticeTitles()).toEqual([]);
    });
  });

  it('holds the loading view until it can tell why there are no matches', async () => {
    let answerPosted: (nights: string[]) => void = () => undefined;
    let answerPlayoffs: (season: null) => void = () => undefined;
    reads.posted.mockReturnValue(new Promise((resolve) => (answerPosted = resolve)));
    reads.playoffs.mockReturnValue(new Promise((resolve) => (answerPlayoffs = resolve)));
    // The address names the night, so nothing but the season asks for the wait.
    await openSchedule(`/schedule?date=${NOV_19}`);
    const isWaiting = () => screen.queryByRole('tabpanel')?.textContent === '';
    expect(isWaiting()).toBe(true);

    await act(async () => {
      answerPlayoffs(null);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(isWaiting()).toBe(true);

    await act(async () => {
      answerPosted([NOV_19]);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(isWaiting()).toBe(false);
    expect(noticeTitles()).toEqual(['Between seasons']);
  });

  it('prints no date until it knows the night it opens on', async () => {
    let answerPosted: (nights: string[]) => void = () => undefined;
    reads.posted.mockReturnValue(new Promise((resolve) => (answerPosted = resolve)));
    await openSchedule();
    // December 31 is only the next Thursday.
    expect(screen.queryByText(/12\.31|December 31/)).not.toBeInTheDocument();
    expect(screen.getByText('THU 00.00')).toHaveClass('invisible');

    await act(async () => {
      answerPosted([NOV_19]);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.getByRole('heading', { name: 'Thursday, January 7' })).toBeInTheDocument();
    expect(screen.queryByText('THU 00.00')).not.toBeInTheDocument();
  });

  it('prints a night that the address names at once', async () => {
    reads.posted.mockReturnValue(new Promise(() => undefined));
    await openSchedule(`/schedule?date=${NOV_19}`);

    expect(screen.getByRole('heading', { name: 'Thursday, November 19' })).toHaveTextContent(
      'THU 11.19'
    );
  });

  it('falls back to the next Thursday when the matches fail', async () => {
    reads.matches.mockRejectedValue(new Error('boom'));
    await openSchedule();

    expect(
      await screen.findByRole('heading', { name: 'Thursday, December 24' }, { timeout: 5000 })
    ).toBeInTheDocument();
  }, 10_000);

  // Mid-season: the matches themselves say that a season runs.
  it('is right about a posted night while the season read fails', async () => {
    vi.setSystemTime(leagueNoon(2026, 11, 17));
    reads.active.mockRejectedValue(new Error('boom'));
    reads.matches.mockResolvedValue([matchRow(NOV_12)]);
    await openSchedule(`/schedule?date=${NOV_19}`);

    expect(noticeTitles()).toEqual([]);
    expect(reads.playoffs).not.toHaveBeenCalled();
    openTab('Upcoming');
    expect(screen.getByText('Match-ups for THU 11.19 are not posted yet')).toBeInTheDocument();
  });
});
