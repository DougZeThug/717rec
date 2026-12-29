import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

const { mockIn, mockSelect, mockRange, mockMatch } = vi.hoisted(() => ({
  mockMatch: vi.fn(),
  mockIn: vi.fn(),
  mockSelect: vi.fn(),
  mockRange: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: (columns: string) => {
        mockSelect(columns);
        return {
          in: (column: string, ids: string[]) => {
            mockIn(column, ids);
            return { order: () => ({ range: mockRange }) };
          },
          eq: (_column: string, id: string) => ({ maybeSingle: () => mockMatch(id) }),
        };
      },
    }),
  },
}));
vi.mock('@/utils/logger', () => ({ errorLog: vi.fn(), warnLog: vi.fn(), dbLog: vi.fn() }));

import { LiveScoredMatchesService } from '../LiveScoredMatchesService';

describe('LiveScoredMatchesService.fetchLiveProgress', () => {
  beforeEach(() => vi.clearAllMocks());

  const teams = { team1_id: 'a', team2_id: 'b' };

  it('reads the games of the given matches', async () => {
    mockRange.mockResolvedValue({
      data: [
        { match_id: 'm1', status: 'completed', winner_team_id: 'a', matches: teams },
        { match_id: 'm1', status: 'completed', winner_team_id: 'a', matches: teams },
      ],
      error: null,
    });
    const progress = await LiveScoredMatchesService.fetchLiveProgress(['m1', 'm2']);
    expect(mockIn).toHaveBeenCalledWith('match_id', ['m1', 'm2']);
    expect(progress.get('m1')?.isDecided).toBe(true);
    expect(progress.has('m2')).toBe(false);
  });

  it('reads past the first 1,000 games', async () => {
    const row = { match_id: 'm1', status: 'completed', winner_team_id: 'a', matches: teams };
    mockRange
      .mockResolvedValueOnce({ data: Array(1000).fill({ ...row, match_id: 'm0' }), error: null })
      .mockResolvedValueOnce({ data: [row, row], error: null });
    const progress = await LiveScoredMatchesService.fetchLiveProgress(['m0', 'm1']);
    expect(mockRange).toHaveBeenLastCalledWith(1000, 1999);
    expect(progress.get('m1')?.isDecided).toBe(true);
  });

  it('asks for nothing with no matches', async () => {
    expect((await LiveScoredMatchesService.fetchLiveProgress([])).size).toBe(0);
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it('throws a failed read', async () => {
    mockRange.mockResolvedValue({
      data: null,
      error: { message: 'nope', code: '42P01', details: null, hint: null },
    });
    await expect(LiveScoredMatchesService.fetchLiveProgress(['m1'])).rejects.toThrow(DatabaseError);
  });
});

describe('LiveScoredMatchesService.fetchMatchToReport', () => {
  beforeEach(() => vi.clearAllMocks());

  const row = { team1_id: 'a', team2_id: 'b', iscompleted: false };
  const won = { match_id: 'm1', status: 'completed', winner_team_id: 'a', matches: row };

  it('gives the match as it is now, and whether live scoring has a winner', async () => {
    mockMatch.mockResolvedValue({ data: row, error: null });
    mockRange.mockResolvedValueOnce({ data: [won], error: null });
    const read = () => LiveScoredMatchesService.fetchMatchToReport('m1');
    expect(await read()).toEqual({ match: row, isDecided: false });
    mockRange.mockResolvedValueOnce({ data: [won, won], error: null });
    expect(await read()).toEqual({ match: row, isDecided: true });
    expect(mockMatch).toHaveBeenCalledWith('m1');
  });

  it('gives no match for one that left the schedule, and throws a failed read', async () => {
    mockRange.mockResolvedValue({ data: [], error: null });
    mockMatch.mockResolvedValueOnce({ data: null, error: null });
    expect((await LiveScoredMatchesService.fetchMatchToReport('m1')).match).toBeNull();
    mockMatch.mockResolvedValueOnce({
      data: null,
      error: { message: 'nope', code: '42P01', details: null, hint: null },
    });
    await expect(LiveScoredMatchesService.fetchMatchToReport('m1')).rejects.toThrow(DatabaseError);
  });
});
