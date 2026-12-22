import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';
import type { TeamTotals } from '@/utils/career/types';

const mockUseTeamsQuery = vi.fn();
const mockUseQuery = vi.fn();
const mockFetchQuery = vi.fn();

vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: (options: unknown) => mockUseTeamsQuery(options),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: unknown) => mockUseQuery(options),
  useQueryClient: () => ({ fetchQuery: mockFetchQuery }),
}));

// The table read awaits the full team list through this query. Mocked so the
// team service (and the Supabase client behind it) stays out of the file.
vi.mock('@/hooks/teams/fullTeamListQuery', () => ({
  fullTeamListQuery: () => ({ queryKey: ['teams', { includeHidden: true }] }),
}));

// useQuery is mocked above, so the query function does not run by itself. This
// keeps the real module — and the Supabase client it imports — out of the file.
// Only the last test takes the query function and runs it, with the totals it
// sets here. The path must be the alias; a relative one resolves against this
// test's own directory and silently matches nothing.
vi.mock('@/services/career/computeAllTeamsTotals', () => ({
  computeAllTeamsTotals: vi.fn(),
  computeCareerTableTotals: vi.fn(),
}));

import {
  computeAllTeamsTotals,
  computeCareerTableTotals,
} from '@/services/career/computeAllTeamsTotals';

import { useCareerRankings } from '../useCareerRankings';

describe('useCareerRankings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  // Raised in review of the B-36 fix: the rankings query is disabled until the
  // team list arrives, so it can never report the team fetch's own failure. Its
  // error stayed null and its data stayed undefined, which every consumer read
  // as an empty league — the report card and the GPA leaderboard both said
  // "not enough data" when the request had in fact failed.
  it('reports the team fetch failure that disables its own query', () => {
    const teamsError = new Error('teams down');
    mockUseTeamsQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: teamsError,
      refetch: vi.fn(),
    });

    const { result } = renderHook(() => useCareerRankings());

    expect(result.current.error).toBe(teamsError);
    // The query it wraps saw nothing at all.
    expect(mockUseQuery.mock.calls[0][0].enabled).toBe(false);
  });

  it('flags isError, not just error, when the prerequisite fails', () => {
    // Spreading the query alone left `error` set while `isError` stayed false,
    // so a consumer reading the standard flag would miss the failure.
    mockUseTeamsQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('teams down'),
      refetch: vi.fn(),
    });

    const { result } = renderHook(() => useCareerRankings());

    expect(result.current.isError).toBe(true);
  });

  it('does not refetch its disabled query when the team refetch fails again', async () => {
    const refetchQuery = vi.fn().mockResolvedValue({});
    mockUseTeamsQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('teams down'),
      // Still failing on retry.
      refetch: vi.fn().mockResolvedValue({ error: new Error('teams still down') }),
    });
    mockUseQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
      refetch: refetchQuery,
    });

    const { result } = renderHook(() => useCareerRankings());
    await result.current.refetch();

    // That query is disabled while the team list is missing, so refetching it
    // would resolve with the stale empty state and read as a success.
    expect(refetchQuery).not.toHaveBeenCalled();
  });

  it('retries the team query, not only its own', async () => {
    const refetchTeams = vi.fn().mockResolvedValue({});
    const refetchQuery = vi.fn().mockResolvedValue({});
    mockUseTeamsQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('teams down'),
      refetch: refetchTeams,
    });
    mockUseQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
      refetch: refetchQuery,
    });

    const { result } = renderHook(() => useCareerRankings());
    await result.current.refetch();

    // Retrying only its own query could never recover: that query is disabled
    // until the team list is back.
    expect(refetchTeams).toHaveBeenCalled();
  });

  it('is still loading while its prerequisite is', () => {
    mockUseTeamsQuery.mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
      refetch: vi.fn(),
    });

    const { result } = renderHook(() => useCareerRankings());

    // A disabled query reports isLoading false, which read as "loaded, empty"
    // and flashed the no-data message while the teams were still arriving.
    expect(result.current.isLoading).toBe(true);
  });

  // Raised in review: the custom refetch used to hand back the stale rankings
  // result, which reported no error, so an awaiting caller read a failed retry
  // as a success. It resolves with nothing now — the failure is read from
  // `error`, which is the one channel that reports both this query's failure
  // and its prerequisite's.
  it('resolves its retry with nothing rather than a result that hides the failure', async () => {
    mockUseTeamsQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('teams down'),
      refetch: vi.fn().mockResolvedValue({ error: new Error('teams still down') }),
    });

    const { result } = renderHook(() => useCareerRankings());

    await expect(result.current.refetch()).resolves.toBeUndefined();
    // The failure is still visible, on the field the UI reads.
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.isError).toBe(true);
  });

  // Standings asked for the career read with Hidden teams and the Team page
  // without, so the same ~12 reads ran twice under two keys. Every caller now
  // shares one read of the full list.
  it('reads the full team list and uses one key for every caller', () => {
    mockUseTeamsQuery.mockReturnValue({
      data: [{ id: 't1' }, { id: 't2' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderHook(() => useCareerRankings());
    renderHook(() => useCareerRankings({ includeHidden: true }));

    expect(mockUseTeamsQuery.mock.calls.map((call) => call[0])).toEqual([
      { includeHidden: true },
      { includeHidden: true },
    ]);
    const keys = mockUseQuery.mock.calls.map((call) => call[0].queryKey);
    expect(keys).toEqual([
      ['careerRankings', ['t1', 't2']],
      ['careerRankings', ['t1', 't2']],
    ]);
    // A score save and a season rollover invalidate every key under this root.
    expect(keys[0][0]).toBe('careerRankings');
  });

  describe('a caller that leaves Hidden teams out', () => {
    // As the list reads NOW. Pine was moved to Hidden after the rankings were
    // read, and Oak was moved out of it: the cached rows still say otherwise.
    const teamsNow = [
      { id: 'oak', divisionName: 'Recreational' },
      { id: 'pine', divisionName: 'Hidden' },
      { id: 'elm', divisionName: 'Competitive' },
    ];
    const cachedRankings = [
      { teamId: 'pine', divisionName: 'Competitive', careerPowerScore: 70 },
      { teamId: 'oak', divisionName: 'Hidden', careerPowerScore: 60 },
      { teamId: 'elm', divisionName: 'Competitive', careerPowerScore: 50 },
    ];

    beforeEach(() => {
      mockUseTeamsQuery.mockReturnValue({
        data: teamsNow,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });
      mockUseQuery.mockReturnValue({
        data: cachedRankings,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });
    });

    it('drops the teams that are Hidden in the team list now, and keeps the order', () => {
      const { result } = renderHook(() => useCareerRankings());

      expect(result.current.data?.map((row) => row.teamId)).toEqual(['oak', 'elm']);
    });

    it('gives a caller that wants Hidden teams the whole read', () => {
      const { result } = renderHook(() => useCareerRankings({ includeHidden: true }));

      expect(result.current.data).toBe(cachedRankings);
    });

    it('keeps the same list between renders, so memos downstream do not rerun', () => {
      const { result, rerender } = renderHook(() => useCareerRankings());
      const first = result.current.data;

      rerender();

      expect(result.current.data).toBe(first);
    });
  });

  // The public rows must be exactly what the old public-only read gave. Two
  // teams tie on purpose (Ash and Birch, 55): the sort keeps the name order
  // whether or not the Hidden team sits between them.
  it('gives a public caller the same rows the public-only read gave', async () => {
    const team = (id: string, name: string, divisionName: string) => ({ id, name, divisionName });
    const everyTeam = [
      team('ash', 'Ash', 'Competitive'),
      team('gone', 'Ghosts', 'Hidden'),
      team('birch', 'Birch', 'Recreational'),
      team('cedar', 'Cedar', 'Intermediate'),
    ] as unknown as Team[];
    const scores: Record<string, number> = { ash: 55, gone: 90, birch: 55, cedar: 70 };
    vi.mocked(computeAllTeamsTotals).mockImplementation((teams: Team[]) => {
      return Promise.resolve(
        new Map(
          teams.map((t) => [
            t.id,
            {
              career_match_wins: 3,
              career_match_losses: 1,
              career_game_wins: 7,
              career_game_losses: 3,
              career_playoff_wins: 0,
              career_playoff_losses: 0,
              championships: 0,
              runner_ups: 0,
              playoff_finishes: [],
              career_power_score: scores[t.id],
              career_sweep_rate: 0,
              career_clutch_win_pct: 0,
              career_clutch_game3s: 0,
              career_sos: 0.5,
            } as unknown as TeamTotals,
          ])
        )
      );
    });
    const teamsResult = (data: Team[]) => ({
      data,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    // The old public read: the same query function over the public list only.
    mockUseTeamsQuery.mockReturnValue(
      teamsResult(everyTeam.filter((t) => t.divisionName !== 'Hidden'))
    );
    renderHook(() => useCareerRankings());
    const publicOnly = await mockUseQuery.mock.calls[0][0].queryFn();

    // Now: one read of every team, Hidden ones dropped for this caller.
    mockUseTeamsQuery.mockReturnValue(teamsResult(everyTeam));
    const { result, rerender } = renderHook(() => useCareerRankings());
    const shared = await mockUseQuery.mock.lastCall?.[0].queryFn();
    mockUseQuery.mockReturnValue({ data: shared, isLoading: false, error: null, refetch: vi.fn() });
    rerender();

    expect(publicOnly.map((row: { teamId: string }) => row.teamId)).toEqual([
      'cedar',
      'ash',
      'birch',
    ]);
    expect(result.current.data).toEqual(publicOnly);
  });

  it('exposes only the fields its consumers use', () => {
    mockUseTeamsQuery.mockReturnValue({
      data: [{ id: 't1' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    const { result } = renderHook(() => useCareerRankings());

    // A narrow shape on purpose: patching fields onto a borrowed query object
    // is what let `isError` and the retry contradict `error`.
    expect(Object.keys(result.current).sort()).toEqual([
      'data',
      'error',
      'isError',
      'isLoading',
      'refetch',
    ]);
  });

  it('passes its own error through when the team list is fine', () => {
    const queryError = new Error('rankings down');
    mockUseTeamsQuery.mockReturnValue({
      data: [{ id: 't1' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: queryError,
      refetch: vi.fn(),
    });

    const { result } = renderHook(() => useCareerRankings());

    expect(result.current.error).toBe(queryError);
  });

  // The query function itself: the batch totals in, one ranking row per team out.
  // Teams are listed worst first on purpose, so the order can only come from the sort.
  // Every count in the top row has its own value (12, 4, 27, 13, 6, 9, 2, 1, 5 and 3 finishes),
  // so a field read from the wrong total cannot give the right number by chance.
  // "Mid Team" has MORE match wins (14) than "High Team" (12) but a lower career power score,
  // so a sort by match wins would put Mid first and fail the order check below.
  // Worked out by hand for "High Team" (the row checked in full):
  //   match win % = 12 / (12 + 4) = 0.75
  //   game win %  = 27 / (27 + 13) = 0.675
  //   playoff win % = 6 / (6 + 9) = 0.4
  //   playoffFinishes = the number of finishes listed (3), not the list itself
  // "Mid Team" played no playoff match, so its playoff win % is 0 (not NaN).
  it('builds one row per team with every field mapped, best career power score first', async () => {
    const totalsFor = (fields: Partial<TeamTotals>): TeamTotals =>
      ({
        career_match_wins: 0,
        career_match_losses: 0,
        career_game_wins: 0,
        career_game_losses: 0,
        career_playoff_wins: 0,
        career_playoff_losses: 0,
        championships: 0,
        runner_ups: 0,
        playoff_finishes: [],
        career_power_score: 0,
        career_sweep_rate: 0,
        career_clutch_win_pct: 0,
        career_clutch_game3s: 0,
        career_sos: 0,
        ...fields,
      }) as TeamTotals;
    const teams = [
      { id: 'team-low', name: 'Low Team', divisionName: 'Recreational' },
      {
        id: 'team-high',
        name: 'High Team',
        logoUrl: 'high-logo.png',
        imageUrl: 'high-image.png',
        divisionName: 'Competitive',
      },
      { id: 'team-mid', name: 'Mid Team', divisionName: 'Intermediate' },
    ] as unknown as Team[];
    mockUseTeamsQuery.mockReturnValue({
      data: teams,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    vi.mocked(computeAllTeamsTotals).mockResolvedValue(
      new Map([
        ['team-low', totalsFor({ career_power_score: 41.2 })],
        [
          'team-high',
          totalsFor({
            career_match_wins: 12,
            career_match_losses: 4,
            career_game_wins: 27,
            career_game_losses: 13,
            career_playoff_wins: 6,
            career_playoff_losses: 9,
            championships: 2,
            runner_ups: 1,
            playoff_finishes: [
              { rank: 1, season_name: 'Spring 2025', division_name: 'Competitive' },
              { rank: 2, season_name: 'Fall 2025', division_name: 'Competitive' },
              { rank: 3, season_name: 'Spring 2026', division_name: 'Competitive' },
            ],
            career_power_score: 88.6,
            career_sweep_rate: 0.5,
            career_clutch_win_pct: 0.6,
            career_clutch_game3s: 5,
            career_sos: 0.55,
          }),
        ],
        ['team-mid', totalsFor({ career_power_score: 63.4, career_match_wins: 14 })],
      ])
    );

    renderHook(() => useCareerRankings());
    const rankings = await mockUseQuery.mock.calls[0][0].queryFn();

    expect(rankings.map((row: { teamId: string }) => row.teamId)).toEqual([
      'team-high',
      'team-mid',
      'team-low',
    ]);
    expect(rankings[0]).toEqual({
      teamId: 'team-high',
      teamName: 'High Team',
      logoUrl: 'high-logo.png',
      imageUrl: 'high-image.png',
      divisionName: 'Competitive',
      careerMatchWins: 12,
      careerMatchLosses: 4,
      careerWinPercentage: 0.75,
      careerGameWins: 27,
      careerGameLosses: 13,
      careerGameWinPercentage: 0.675,
      careerPlayoffWins: 6,
      careerPlayoffLosses: 9,
      careerPlayoffWinPercentage: 0.4,
      championships: 2,
      runnerUps: 1,
      careerSweepRate: 0.5,
      careerClutchWinPct: 0.6,
      careerClutchGame3s: 5,
      careerPowerScore: 88.6,
      careerSos: 0.55,
      playoffFinishes: 3,
    });
    expect(rankings[1].careerPlayoffWinPercentage).toBe(0);
  });

  describe('the Standings career table read (tableOnly)', () => {
    const listed = [
      { id: 'oak', name: 'Oak', divisionName: 'Recreational' },
      { id: 'pine', name: 'Pine', divisionName: 'Hidden' },
    ];
    const row = (teamId: string, careerPowerScore: number) => ({ teamId, careerPowerScore });

    // Its own key under the same root: a score save and a season rollover
    // invalidate ['careerRankings'], which covers it. It shares no cache with
    // the full read, whose sweep and clutch figures the report cards need.
    it('uses its own key under the career root, without team ids', () => {
      mockUseTeamsQuery.mockReturnValue({
        data: listed,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      renderHook(() => useCareerRankings({ tableOnly: true }));

      expect(mockUseQuery.mock.calls[0][0].queryKey).toEqual(['careerRankings', 'table']);
    });

    // Off-season it starts after the small seasons read, not after the teams read.
    it('starts while the team list is still loading', () => {
      mockUseTeamsQuery.mockReturnValue({
        data: undefined,
        isLoading: true,
        error: null,
        refetch: vi.fn(),
      });

      const { result } = renderHook(() => useCareerRankings({ tableOnly: true }));

      expect(mockUseQuery.mock.calls[0][0].enabled).toBe(true);
      expect(result.current.isLoading).toBe(true);
    });

    it('stays off when the team list failed, and reports that failure', () => {
      const teamsError = new Error('teams down');
      mockUseTeamsQuery.mockReturnValue({
        data: undefined,
        isLoading: false,
        error: teamsError,
        refetch: vi.fn(),
      });

      const { result } = renderHook(() => useCareerRankings({ tableOnly: true }));

      expect(mockUseQuery.mock.calls[0][0].enabled).toBe(false);
      expect(result.current.error).toBe(teamsError);
    });

    it('stays off while its caller holds it back', () => {
      mockUseTeamsQuery.mockReturnValue({
        data: listed,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      renderHook(() => useCareerRankings({ tableOnly: true, enabled: false }));

      expect(mockUseQuery.mock.calls[0][0].enabled).toBe(false);
    });

    // One teams request: the list comes from the shared teams query, and the
    // rows are built from the list it awaited.
    it('awaits the shared team list and builds its rows from that list', async () => {
      mockUseTeamsQuery.mockReturnValue({
        data: undefined,
        isLoading: true,
        error: null,
        refetch: vi.fn(),
      });
      const teamList = Promise.resolve(listed);
      mockFetchQuery.mockReturnValue(teamList);
      vi.mocked(computeCareerTableTotals).mockImplementation(async (teams) => ({
        teams: (await teams) as unknown as Team[],
        totals: new Map([
          ['oak', { career_match_wins: 1, career_match_losses: 1 } as unknown as TeamTotals],
          ['pine', { career_match_wins: 3, career_match_losses: 0 } as unknown as TeamTotals],
        ]),
      }));

      renderHook(() => useCareerRankings({ tableOnly: true }));
      const rows = await mockUseQuery.mock.calls[0][0].queryFn();

      expect(mockFetchQuery).toHaveBeenCalledWith({ queryKey: ['teams', { includeHidden: true }] });
      expect(vi.mocked(computeCareerTableTotals).mock.calls[0][0]).toBe(teamList);
      expect(computeAllTeamsTotals).not.toHaveBeenCalled();
      expect(rows.map((r: { teamId: string }) => r.teamId).sort()).toEqual(['oak', 'pine']);
    });

    it('drops a team that is no longer listed, and Hidden ones for a public caller', () => {
      mockUseTeamsQuery.mockReturnValue({
        data: listed,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });
      // 'gone' was deleted after the rows were read.
      mockUseQuery.mockReturnValue({
        data: [row('gone', 90), row('pine', 70), row('oak', 60)],
        isLoading: false,
        isFetching: false,
        error: null,
        refetch: vi.fn().mockResolvedValue({}),
      });

      const everyone = renderHook(() =>
        useCareerRankings({ tableOnly: true, includeHidden: true })
      );
      const publicOnly = renderHook(() => useCareerRankings({ tableOnly: true }));

      expect(everyone.result.current.data?.map((r) => r.teamId)).toEqual(['pine', 'oak']);
      expect(publicOnly.result.current.data?.map((r) => r.teamId)).toEqual(['oak']);
    });

    // The key holds no ids, so a team added since the read would be missing
    // until the cache went stale. It reads again, once for that team.
    it('reads again once when the list holds a team the rows do not', () => {
      const refetch = vi.fn().mockResolvedValue({});
      mockUseTeamsQuery.mockReturnValue({
        data: [...listed, { id: 'new', name: 'New Kids', divisionName: 'Recreational' }],
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });
      mockUseQuery.mockReturnValue({
        data: [row('pine', 70), row('oak', 60)],
        isLoading: false,
        isFetching: false,
        error: null,
        refetch,
      });

      const { rerender } = renderHook(() => useCareerRankings({ tableOnly: true }));
      rerender();
      rerender();

      expect(refetch).toHaveBeenCalledTimes(1);
    });

    // A refetch ignores `enabled`, so a closed section with cached rows would
    // start a read. It waits until the section opens.
    it('does not read again for a new team while held back, then reads once enabled', () => {
      const refetch = vi.fn().mockResolvedValue({});
      mockUseTeamsQuery.mockReturnValue({
        data: [...listed, { id: 'new', name: 'New Kids', divisionName: 'Recreational' }],
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });
      mockUseQuery.mockReturnValue({
        data: [row('pine', 70), row('oak', 60)],
        isLoading: false,
        isFetching: false,
        error: null,
        refetch,
      });

      const { rerender } = renderHook(
        ({ enabled }) => useCareerRankings({ tableOnly: true, enabled }),
        { initialProps: { enabled: false } }
      );
      rerender({ enabled: false });
      expect(refetch).not.toHaveBeenCalled();

      rerender({ enabled: true });
      rerender({ enabled: true });
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('does not read again when every listed team has a row', () => {
      const refetch = vi.fn().mockResolvedValue({});
      mockUseTeamsQuery.mockReturnValue({
        data: listed,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });
      mockUseQuery.mockReturnValue({
        data: [row('pine', 70), row('oak', 60)],
        isLoading: false,
        isFetching: false,
        error: null,
        refetch,
      });

      renderHook(() => useCareerRankings({ tableOnly: true }));

      expect(refetch).not.toHaveBeenCalled();
    });

    it('never asks again on the full read, whose key holds the ids', () => {
      const refetch = vi.fn().mockResolvedValue({});
      mockUseTeamsQuery.mockReturnValue({
        data: [...listed, { id: 'new', name: 'New Kids', divisionName: 'Recreational' }],
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });
      mockUseQuery.mockReturnValue({
        data: [row('pine', 70), row('oak', 60)],
        isLoading: false,
        isFetching: false,
        error: null,
        refetch,
      });

      renderHook(() => useCareerRankings({ includeHidden: true }));

      expect(refetch).not.toHaveBeenCalled();
    });
  });
});
