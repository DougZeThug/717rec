import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

// ─── Supabase mock ────────────────────────────────────────────────────────────

const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => mockRpc(fn, args),
    from: (table: string) => mockFrom(table),
  },
}));

vi.mock('@/utils/logger', () => ({
  errorLog: vi.fn(),
  matchLog: vi.fn(),
  teamLog: vi.fn(),
  authLog: vi.fn(),
  warnLog: vi.fn(),
  scoreLog: vi.fn(),
  dbLog: vi.fn(),
}));

vi.mock('@/utils/performance', () => ({
  withTiming: vi.fn((fn: () => unknown) => fn()),
}));

const mockLastMeetings = vi.hoisted(() => vi.fn());
vi.mock('../lastMeetings', () => ({ fetchLastMeetings: mockLastMeetings }));

// Import after mocks
import { warnLog } from '@/utils/logger';

import { HeadToHeadService } from '../HeadToHeadService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const makeH2HResponse = (opponentId: string) => ({
  opponent_id: opponentId,
  wins: 2,
  losses: 1,
  total_matches: 3,
});

const makeTeam = (id: string, name: string) => ({
  id,
  name,
  image_url: null,
});

const makeMatchHistory = (teamId: string, opponentId: string) => ({
  match_id: 'match-x',
  match_date: '2025-03-01T00:00:00Z',
  team1_id: teamId,
  team2_id: opponentId,
  team1_score: 2,
  team2_score: 1,
  iscompleted: true,
});

// ─── getTeamHeadToHead ────────────────────────────────────────────────────────

describe('HeadToHeadService.getTeamHeadToHead', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLastMeetings.mockResolvedValue(new Map());
  });

  it('returns empty array when team has no opponents', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    const records = await HeadToHeadService.getTeamHeadToHead('team-1');
    expect(records).toEqual([]);
  });

  it('returns head-to-head records enriched with opponent name and image', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [makeH2HResponse('opponent-1')],
      error: null,
    });

    mockFrom.mockReturnValue({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: [makeTeam('opponent-1', 'Thunder')],
            error: null,
          }),
      }),
    });

    const records = await HeadToHeadService.getTeamHeadToHead('team-1');
    expect(records).toHaveLength(1);
    expect(records[0].opponent_id).toBe('opponent-1');
    expect(records[0].opponent_name).toBe('Thunder');
  });

  // `last_played_at` is the day the bracket was made when the last match was a
  // playoff match, so it must not reach a screen.
  it('says when the teams last met, and drops the stored date', async () => {
    mockRpc.mockResolvedValue({
      data: [{ ...makeH2HResponse('opp'), last_played_at: '2025-03-15T16:30:00Z' }],
      error: null,
    });
    mockFrom.mockReturnValue({ select: () => ({ in: () => ({ data: [], error: null }) }) });
    mockLastMeetings.mockResolvedValue(new Map([['opp', { playoffSeason: 'Spring 2025' }]]));

    const [record] = await HeadToHeadService.getTeamHeadToHead('team-1');
    expect(record.last_met).toEqual({ playoffSeason: 'Spring 2025' });
    expect(record).not.toHaveProperty('last_played_at');

    // An extra read: when it fails the records stay, with no last meeting.
    mockLastMeetings.mockRejectedValue(new Error('boom'));
    const [unknown] = await HeadToHeadService.getTeamHeadToHead('team-1');
    expect(unknown).toMatchObject({ wins: 2, last_met: null });
    expect(warnLog).toHaveBeenCalledTimes(1);
  });

  it('uses "Unknown Team" when opponent is not found in teams table', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [makeH2HResponse('missing-opponent')],
      error: null,
    });

    mockFrom.mockReturnValue({
      select: () => ({
        in: () => Promise.resolve({ data: [], error: null }),
      }),
    });

    const records = await HeadToHeadService.getTeamHeadToHead('team-1');
    expect(records[0].opponent_name).toBe('Unknown Team');
  });

  it('throws DatabaseError on RPC error', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        message: 'function not found',
        code: '42883',
        details: null,
        hint: null,
        name: 'PostgrestError',
      },
    });

    await expect(HeadToHeadService.getTeamHeadToHead('team-1')).rejects.toThrow(DatabaseError);
  });

  it('throws DatabaseError when team name fetch fails', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [makeH2HResponse('opponent-1')],
      error: null,
    });

    mockFrom.mockReturnValue({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: null,
            error: {
              message: 'teams fetch error',
              code: '42P01',
              details: null,
              hint: null,
              name: 'PostgrestError',
            },
          }),
      }),
    });

    await expect(HeadToHeadService.getTeamHeadToHead('team-1')).rejects.toThrow(DatabaseError);
  });

  it('calls the get_head_to_head_records RPC function with correct team id', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    await HeadToHeadService.getTeamHeadToHead('team-xyz');
    expect(mockRpc).toHaveBeenCalledWith('get_head_to_head_records', { p_team_id: 'team-xyz' });
  });
});

// ─── getOpponentHistory ───────────────────────────────────────────────────────

describe('HeadToHeadService.getOpponentHistory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLastMeetings.mockResolvedValue(new Map());
  });

  it('returns null when no head-to-head record exists for that opponent', async () => {
    // getTeamHeadToHead returns empty — no record for opponent, and no match either
    mockRpc
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null });

    const result = await HeadToHeadService.getOpponentHistory('team-1', 'opponent-1');
    expect(result).toBeNull();
  });

  // The record counts decided matches only.
  it('returns the matches of two teams that only tied', async () => {
    const tie = { ...makeMatchHistory('team-1', 'opponent-1'), winner_id: null };
    mockRpc
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [tie], error: null });
    mockFrom.mockReturnValueOnce({
      select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }),
    });

    const result = await HeadToHeadService.getOpponentHistory('team-1', 'opponent-1');
    expect(result?.matches).toEqual([{ ...tie, playoff: null }]);
    expect(result?.summary).toMatchObject({ opponent_id: 'opponent-1', wins: 0, losses: 0 });
  });

  it('returns match history and summary when records exist', async () => {
    // First RPC call: getTeamHeadToHead
    mockRpc.mockResolvedValueOnce({
      data: [makeH2HResponse('opponent-1')],
      error: null,
    });

    // Teams lookup for getTeamHeadToHead
    mockFrom.mockReturnValueOnce({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: [makeTeam('opponent-1', 'Thunder')],
            error: null,
          }),
      }),
    });

    // Second RPC call: get_opponent_match_history
    mockRpc.mockResolvedValueOnce({
      data: [makeMatchHistory('team-1', 'opponent-1')],
      error: null,
    });

    const result = await HeadToHeadService.getOpponentHistory('team-1', 'opponent-1');

    expect(result).not.toBeNull();
    expect(result?.matches).toHaveLength(1);
    expect(result?.summary.opponent_id).toBe('opponent-1');
    expect(result?.summary.wins).toBe(2);
  });

  it('throws DatabaseError when match history RPC fails', async () => {
    // Head-to-head records success
    mockRpc.mockResolvedValueOnce({
      data: [makeH2HResponse('opponent-1')],
      error: null,
    });

    // Teams lookup
    mockFrom.mockReturnValueOnce({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: [makeTeam('opponent-1', 'Thunder')],
            error: null,
          }),
      }),
    });

    // Match history RPC fails
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'rpc error',
        code: '42883',
        details: null,
        hint: null,
        name: 'PostgrestError',
      },
    });

    await expect(HeadToHeadService.getOpponentHistory('team-1', 'opponent-1')).rejects.toThrow(
      DatabaseError
    );
  });

  it('passes correct arguments to the match history RPC', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [makeH2HResponse('opp-2')],
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        in: () => Promise.resolve({ data: [makeTeam('opp-2', 'Lightning')], error: null }),
      }),
    });

    mockRpc.mockResolvedValueOnce({ data: [], error: null });

    await HeadToHeadService.getOpponentHistory('my-team', 'opp-2');

    expect(mockRpc).toHaveBeenCalledWith('get_opponent_match_history', {
      p_team_id: 'my-team',
      p_opponent_id: 'opp-2',
    });
  });

  it('returns empty matches array when match history is null', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [makeH2HResponse('opponent-1')],
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        in: () => Promise.resolve({ data: [makeTeam('opponent-1', 'Storm')], error: null }),
      }),
    });

    // RPC returns null data (no matches)
    mockRpc.mockResolvedValueOnce({ data: null, error: null });

    const result = await HeadToHeadService.getOpponentHistory('team-1', 'opponent-1');
    expect(result?.matches).toEqual([]);
  });

  describe('playoff matches', () => {
    const playoffRow = (
      id: string,
      match_type: string,
      round: number,
      season: { id: string; name: string; start_date: string } | null
    ) => ({
      id,
      match_type,
      round,
      bracket_id: season && `b-${season.id}`,
      brackets: season && { wb_champion_id: 'champ', seasons: season },
    });

    const spring = { id: 's-spring', name: 'Spring 2026', start_date: '2026-03-01' };
    const fall = { id: 's-fall', name: 'Fall 2025', start_date: '2025-09-01' };

    /** The record, then the match list, then the playoff read. */
    const fetchHistory = async (ids: string[], playoffResult: unknown) => {
      mockRpc
        .mockResolvedValueOnce({ data: [makeH2HResponse('opp')], error: null })
        .mockResolvedValueOnce({ data: ids.map((id) => ({ id })), error: null });
      const select = vi.fn();
      const inIds = vi.fn().mockResolvedValue(playoffResult);
      mockFrom
        .mockReturnValueOnce({
          select: () => ({
            in: () => Promise.resolve({ data: [makeTeam('opp', 'Storm')], error: null }),
          }),
        })
        .mockReturnValueOnce({ select: select.mockReturnValue({ in: inIds }) });
      const history = await HeadToHeadService.getOpponentHistory('team-1', 'opp');
      return { matches: history?.matches, select, inIds };
    };

    beforeEach(() => {
      mockRpc.mockReset();
      mockFrom.mockReset();
    });

    it('marks them with their season and round, after the regular season matches', async () => {
      const { matches, select, inIds } = await fetchHistory(['p1', 'r1', 'p2', 'r2'], {
        data: [playoffRow('p1', 'winners', 2, fall), playoffRow('p2', 'losers', 1, null)],
        error: null,
      });

      expect(matches).toEqual([
        { id: 'r1', playoff: null },
        { id: 'r2', playoff: null },
        {
          id: 'p1',
          playoff: {
            seasonId: 's-fall',
            seasonName: 'Fall 2025',
            matchType: 'winners',
            round: 2,
            bracketId: 'b-s-fall',
            championId: 'champ',
          },
        },
        // No bracket or no season: still a playoff match.
        {
          id: 'p2',
          playoff: {
            seasonId: null,
            seasonName: null,
            matchType: 'losers',
            round: 1,
            bracketId: null,
            championId: null,
          },
        },
      ]);
      expect(mockFrom).toHaveBeenLastCalledWith('playoff_matches');
      // Two foreign keys go to brackets, so the embed must name one.
      expect(select).toHaveBeenCalledWith(
        expect.stringContaining('brackets!playoff_matches_bracket_id_fkey(wb_champion_id, seasons(')
      );
      expect(inIds).toHaveBeenCalledWith('id', ['p1', 'r1', 'p2', 'r2']);
    });

    it('lists the newest season first, and the last match of a bracket first', async () => {
      const { matches } = await fetchHistory(['fw', 'sw1', 'sl', 'sf1', 'sf2'], {
        data: [
          playoffRow('fw', 'winners', 1, fall),
          playoffRow('sw1', 'winners', 1, spring),
          playoffRow('sl', 'losers', 4, spring),
          playoffRow('sf1', 'finals', 1, spring),
          playoffRow('sf2', 'finals', 2, spring),
        ],
        error: null,
      });
      expect(matches?.map((match) => match.id)).toEqual(['sf2', 'sf1', 'sl', 'sw1', 'fw']);
    });

    // Compare reads its series score through here: a failed extra must not take it down.
    it('keeps the history, unmarked, when the playoff read fails', async () => {
      const { matches } = await fetchHistory(['p1', 'r1'], {
        data: null,
        error: { message: 'boom', code: '500', details: null, hint: null, name: 'PostgrestError' },
      });
      expect(matches).toEqual([{ id: 'p1' }, { id: 'r1' }]);
      expect(warnLog).toHaveBeenCalledTimes(1);
    });

    it('does not ask for playoff rounds when there are no matches', async () => {
      const { matches } = await fetchHistory([], { data: [], error: null });
      expect(matches).toEqual([]);
      expect(mockFrom).toHaveBeenCalledTimes(1);
    });
  });
});
