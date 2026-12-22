import { act, renderHook } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

import { getMatchDateKey, useMyNextMatch } from '../useMyNextMatch';

vi.mock('@/contexts/auth-context', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: vi.fn(),
}));

vi.mock('@/hooks/useTeamMatches', () => ({
  useTeamMatches: vi.fn(),
}));

import { useAuth } from '@/contexts/auth-context';
import { useTeamMatches } from '@/hooks/useTeamMatches';
import { useTeamMembership } from '@/hooks/useTeamMembership';

const mockUser = { id: 'user-1', email: 'user@example.com' };

const mockMembership = {
  team_id: 'team-1',
  is_approved: true,
  team: { name: 'Alpha', logoUrl: null, imageUrl: null },
};

const makeMatch = (id: string, date: string, completed = false) =>
  ({
    id,
    team1Id: 'team-1',
    team2Id: 'team-2',
    date,
    iscompleted: completed,
    round_number: 1,
    team1Details: null,
    team2Details: { name: 'Beta', image_url: null, logo_url: null },
  }) as unknown as Match;

describe('useMyNextMatch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The card now compares match times with the clock (overdue after 16 hours),
    // so pin "now" before every date below. Only Date is faked.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-04-20T16:00:00Z'));
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: mockUser });
    (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
      membership: mockMembership,
      isFetching: false,
      isLoading: false,
    });
    (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
      upcomingMatches: [],
      pastMatches: [],
      isLoadingMatches: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns isLoading=false and no membership when no user', () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: null });
    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.isLoading).toBe(false);
    expect(result.current.hasTeamMembership).toBe(false);
    expect(result.current.matches).toEqual([]);
  });

  it('returns isLoading=true while the membership query is still fetching', () => {
    // isFetching is the query; isLoading is the join/leave mutation flag and is
    // false on a first load, which is why the skeleton used to be skipped.
    (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
      membership: null,
      isFetching: true,
      isLoading: false,
    });
    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.isLoading).toBe(true);
  });

  it('returns hasTeamMembership=false when membership is unapproved', () => {
    (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
      membership: { ...mockMembership, is_approved: false },
      isFetching: false,
      isLoading: false,
    });
    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.hasTeamMembership).toBe(false);
  });

  it('returns upcoming matches with opponent details and isPreviousMatches=false', () => {
    (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
      upcomingMatches: [makeMatch('m-1', '2026-05-01T18:00:00Z')],
      pastMatches: [],
      isLoadingMatches: false,
    });
    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.isPreviousMatches).toBe(false);
    expect(result.current.matches).toHaveLength(1);
    expect(result.current.matches[0].opponent.name).toBe('Beta');
    expect(result.current.hasTeamMembership).toBe(true);
  });

  it('returns all matches on same earliest date', () => {
    (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
      upcomingMatches: [
        makeMatch('m-1', '2026-05-01T18:00:00Z'),
        makeMatch('m-2', '2026-05-01T20:00:00Z'),
        makeMatch('m-3', '2026-05-08T18:00:00Z'),
      ],
      pastMatches: [],
      isLoadingMatches: false,
    });
    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.matches).toHaveLength(2); // only May 1 matches
  });

  it('falls back to past matches with isPreviousMatches=true when no upcoming', () => {
    (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
      upcomingMatches: [],
      pastMatches: [
        makeMatch('m-old', '2026-03-15T18:00:00Z', true),
        makeMatch('m-recent', '2026-04-10T18:00:00Z', true),
      ],
      isLoadingMatches: false,
    });
    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.isPreviousMatches).toBe(true);
    expect(result.current.matches).toHaveLength(1);
    expect(result.current.matches[0].match.id).toBe('m-recent');
  });

  it('returns empty matches when no upcoming or past matches', () => {
    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.matches).toEqual([]);
    expect(result.current.overdueMatches).toEqual([]);
    expect(result.current.hasTeamMembership).toBe(true);
  });

  // Thu 7 May 2026, 7 PM EDT, is 23:00 UTC. Last week is Thu 30 Apr.
  describe('with an unscored match from last week', () => {
    beforeEach(() => {
      // Thu 7 May, 5 PM EDT: tonight's games have not started.
      vi.setSystemTime(new Date('2026-05-07T21:00:00Z'));
    });

    it("shows tonight's matches and lists last week's as overdue", () => {
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [
          makeMatch('m-last-week', '2026-04-30T23:00:00Z'),
          makeMatch('m-tonight-7', '2026-05-07T23:00:00Z'),
          makeMatch('m-tonight-830', '2026-05-08T00:30:00Z'),
        ],
        pastMatches: [],
        isLoadingMatches: false,
      });

      const { result } = renderHook(() => useMyNextMatch());

      expect(result.current.isPreviousMatches).toBe(false);
      expect(result.current.matches.map((m) => m.match.id)).toEqual([
        'm-tonight-7',
        'm-tonight-830',
      ]);
      expect(result.current.overdueMatches.map((m) => m.match.id)).toEqual(['m-last-week']);
      expect(result.current.overdueMatches[0].opponent.name).toBe('Beta');
    });

    it("keeps tonight's final match on the card next to the open one", () => {
      vi.setSystemTime(new Date('2026-05-08T00:05:00Z')); // 8:05 PM EDT
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [makeMatch('m-830', '2026-05-08T00:30:00Z')],
        pastMatches: [makeMatch('m-630', '2026-05-07T22:30:00Z', true)],
        isLoadingMatches: false,
      });

      const { result } = renderHook(() => useMyNextMatch());

      expect(result.current.isPreviousMatches).toBe(false);
      expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-630', 'm-830']);
      expect(result.current.overdueMatches).toEqual([]);
    });

    it('falls back to the last night played when only the overdue match is left', () => {
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [makeMatch('m-last-week', '2026-04-30T23:00:00Z')],
        pastMatches: [makeMatch('m-played', '2026-04-23T23:00:00Z', true)],
        isLoadingMatches: false,
      });

      const { result } = renderHook(() => useMyNextMatch());

      expect(result.current.isPreviousMatches).toBe(true);
      expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-played']);
      expect(result.current.overdueMatches.map((m) => m.match.id)).toEqual(['m-last-week']);
    });
  });

  it('moves an unscored match to overdue when it passes 16 hours while the page is open', () => {
    // Fake setTimeout too, so the clock hook's timer can be run forward.
    vi.useFakeTimers();
    // Fri 8 May, 10:59 AM EDT. Last night's 7 PM match turns overdue at 11 AM.
    vi.setSystemTime(new Date('2026-05-08T14:59:00Z'));
    (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
      upcomingMatches: [makeMatch('m-7pm', '2026-05-07T23:00:00Z')],
      pastMatches: [makeMatch('m-630', '2026-05-07T22:30:00Z', true)],
      isLoadingMatches: false,
    });

    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-630', 'm-7pm']);
    expect(result.current.isPreviousMatches).toBe(false);
    expect(result.current.overdueMatches).toEqual([]);

    act(() => {
      vi.advanceTimersByTime(61 * 1000);
    });

    // No active night left: the card falls back to the night already played,
    // and the unscored match moves to the owed line.
    expect(result.current.isPreviousMatches).toBe(true);
    expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-630']);
    expect(result.current.overdueMatches.map((m) => m.match.id)).toEqual(['m-7pm']);
  });

  it('keeps a finished night until its last start + 16 h, then moves on with the page open', () => {
    vi.useFakeTimers();
    // Thu 17 Dec 2026, 10 PM EST: both matches final, next week posted.
    vi.setSystemTime(new Date('2026-12-18T03:00:00Z'));
    (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
      upcomingMatches: [makeMatch('m-next', '2026-12-25T00:00:00Z')],
      pastMatches: [
        makeMatch('m-700', '2026-12-18T00:00:00Z', true),
        makeMatch('m-830', '2026-12-18T01:30:00Z', true),
      ],
      isLoadingMatches: false,
    });

    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-700', 'm-830']);
    expect(result.current.isFinishedNight).toBe(true);
    expect(result.current.nextMatches.map((m) => m.match.id)).toEqual(['m-next']);
    expect(result.current.nextMatches[0].opponent.name).toBe('Beta');

    // To 12:30 PM Friday (8:30 PM + 16 h), plus a moment. The clock waits at
    // most 6 hours at a time, so the page is woken three times on the way.
    for (const minutes of [6 * 60, 6 * 60, 2 * 60 + 30]) {
      act(() => {
        vi.advanceTimersByTime(minutes * 60 * 1000 + 1000);
      });
    }

    expect(result.current.isFinishedNight).toBe(false);
    expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-next']);
    expect(result.current.nextMatches).toEqual([]);
  });

  describe('the off-season', () => {
    it('says so for an approved member when there is no active season', () => {
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [],
        isLoadingMatches: false,
        isOffSeason: true,
      });
      const { result } = renderHook(() => useMyNextMatch());

      expect(result.current.isOffSeason).toBe(true);
      expect(result.current.matches).toEqual([]);
      expect(result.current.myTeam?.name).toBe('Alpha');
    });

    it('does not say so for a request still waiting for approval', () => {
      (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
        membership: { ...mockMembership, is_approved: false },
        isFetching: false,
        isLoading: false,
      });
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [],
        isLoadingMatches: false,
        isOffSeason: true,
      });
      const { result } = renderHook(() => useMyNextMatch());

      expect(result.current.isOffSeason).toBe(false);
    });

    it('does not say so while the matches are loading or after they failed', () => {
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [],
        isLoadingMatches: true,
        isOffSeason: false,
      });
      expect(renderHook(() => useMyNextMatch()).result.current.isOffSeason).toBe(false);

      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [],
        isLoadingMatches: false,
        isMatchesError: true,
        isOffSeason: false,
      });
      expect(renderHook(() => useMyNextMatch()).result.current.isOffSeason).toBe(false);
    });
  });

  it('returns no overdue matches while still loading', () => {
    (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
      upcomingMatches: [makeMatch('m-old', '2026-03-01T23:00:00Z')],
      pastMatches: [],
      isLoadingMatches: true,
    });
    const { result } = renderHook(() => useMyNextMatch());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.overdueMatches).toEqual([]);
  });

  // Matches are stored as UTC timestamps. In a timezone behind UTC, a late
  // evening game lands on the *next* UTC day, so grouping uses the league night.
  describe('grouping across a UTC day boundary (America/New_York)', () => {
    const originalTz = process.env.TZ;

    beforeAll(() => {
      process.env.TZ = 'America/New_York';
    });

    afterAll(() => {
      process.env.TZ = originalTz;
    });

    // Both on Wed Jul 15 local: 7:00 PM EDT and 10:00 PM EDT.
    const earlyEvening = '2026-07-15T23:00:00.000Z';
    const lateEvening = '2026-07-16T02:00:00.000Z';

    it('keeps both upcoming matches from the same local evening', () => {
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [makeMatch('m-7pm', earlyEvening), makeMatch('m-10pm', lateEvening)],
        pastMatches: [],
        isLoadingMatches: false,
      });

      const { result } = renderHook(() => useMyNextMatch());

      expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-7pm', 'm-10pm']);
    });

    it('keeps both past matches from the same local evening', () => {
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [
          makeMatch('m-7pm', earlyEvening, true),
          makeMatch('m-10pm', lateEvening, true),
        ],
        isLoadingMatches: false,
      });

      const { result } = renderHook(() => useMyNextMatch());

      expect(result.current.isPreviousMatches).toBe(true);
      expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-7pm', 'm-10pm']);
    });

    it('still separates matches on different local days', () => {
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [
          makeMatch('m-10pm', lateEvening),
          // 7:00 PM EDT the next local day (Thu Jul 16)
          makeMatch('m-next-day', '2026-07-16T23:00:00.000Z'),
        ],
        pastMatches: [],
        isLoadingMatches: false,
      });

      const { result } = renderHook(() => useMyNextMatch());

      expect(result.current.matches.map((m) => m.match.id)).toEqual(['m-10pm']);
    });
  });

  // A failed load used to look like an off-season: the card just vanished.
  describe('a failed load', () => {
    it('reports no error when both loads worked', () => {
      const { result } = renderHook(() => useMyNextMatch());
      expect(result.current.isError).toBe(false);
    });

    it('reports a failed membership and retries only that', () => {
      const refreshMembership = vi.fn();
      const refetchMatches = vi.fn(() => Promise.resolve());
      (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
        membership: null,
        isFetching: false,
        isLoading: false,
        error: 'Failed to load team membership',
        membershipLoadFailed: true,
        refreshMembership,
      });
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [],
        isLoadingMatches: false,
        isMatchesError: false,
        refetchMatches,
      });

      const { result } = renderHook(() => useMyNextMatch());
      expect(result.current.isError).toBe(true);
      expect(result.current.hasTeamMembership).toBe(false);

      result.current.refetch();
      expect(refreshMembership).toHaveBeenCalledTimes(1);
      expect(refetchMatches).not.toHaveBeenCalled();
    });

    it("reports a member's failed matches and retries only those", () => {
      const refreshMembership = vi.fn();
      const refetchMatches = vi.fn(() => Promise.resolve());
      (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
        membership: mockMembership,
        isFetching: false,
        isLoading: false,
        error: null,
        refreshMembership,
      });
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [],
        isLoadingMatches: false,
        isMatchesError: true,
        refetchMatches,
      });

      const { result } = renderHook(() => useMyNextMatch());
      expect(result.current.isError).toBe(true);

      result.current.refetch();
      expect(refetchMatches).toHaveBeenCalledTimes(1);
      expect(refreshMembership).not.toHaveBeenCalled();
    });

    it('ignores a matches error for a request still waiting for approval', () => {
      (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
        membership: { ...mockMembership, is_approved: false },
        isFetching: false,
        isLoading: false,
        error: null,
      });
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [],
        isLoadingMatches: false,
        isMatchesError: true,
      });

      const { result } = renderHook(() => useMyNextMatch());
      expect(result.current.isError).toBe(false);
    });

    it('reports no error when signed out', () => {
      (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: null });
      (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
        membership: null,
        isFetching: false,
        isLoading: false,
        error: 'Failed to load team membership',
        membershipLoadFailed: true,
      });

      const { result } = renderHook(() => useMyNextMatch());
      expect(result.current.isError).toBe(false);
    });

    // A dropped refresh keeps the membership it had (the hook's `error` is set,
    // membershipLoadFailed is not): the card stays as it was, with no error.
    it('reports no error when a membership refresh failed but the membership is held', () => {
      (useTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue({
        membership: mockMembership,
        isFetching: false,
        isLoading: false,
        error: 'Failed to load team membership',
        membershipLoadFailed: false,
      });
      (useTeamMatches as ReturnType<typeof vi.fn>).mockReturnValue({
        upcomingMatches: [],
        pastMatches: [],
        isLoadingMatches: false,
        isMatchesError: false,
        isOffSeason: true,
      });

      const { result } = renderHook(() => useMyNextMatch());
      expect(result.current.isError).toBe(false);
      // The off-season line stays too.
      expect(result.current.isOffSeason).toBe(true);
    });
  });
});

// The key names the league night (America/New_York) on any device, so the
// schedule links from the home card and the team page open the right night.
describe.each(['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'])(
  'getMatchDateKey on a device in %s',
  (zone) => {
    const originalTz = process.env.TZ;
    beforeAll(() => {
      process.env.TZ = zone;
    });
    afterAll(() => {
      process.env.TZ = originalTz;
    });

    it.each([
      // 9 PM Thu 17 Dec is stored as 02:00 UTC on Friday.
      ['2026-12-18T02:00:00.000Z', '2026-12-17'],
      ['2026-12-17T23:30:00.000Z', '2026-12-17'],
      // The first Thursdays after the clocks change (EST, then EDT).
      ['2026-11-06T02:00:00.000Z', '2026-11-05'],
      ['2026-03-13T01:00:00.000Z', '2026-03-12'],
    ])('keys %s to the night %s', (date, night) => {
      expect(getMatchDateKey(makeMatch('m', date))).toBe(night);
    });

    it('gives null for a match with no usable date', () => {
      expect(getMatchDateKey(makeMatch('m', ''))).toBeNull();
      expect(getMatchDateKey(makeMatch('m', 'not a date'))).toBeNull();
    });
  }
);
