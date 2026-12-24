import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

const { mockIn, mockSelect } = vi.hoisted(() => ({ mockIn: vi.fn(), mockSelect: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: (columns: string) => {
        mockSelect(columns);
        return { in: mockIn };
      },
    }),
  },
}));
vi.mock('@/utils/logger', () => ({ errorLog: vi.fn(), warnLog: vi.fn(), dbLog: vi.fn() }));

import { LiveScoredMatchesService } from '../LiveScoredMatchesService';

describe('LiveScoredMatchesService.fetchLiveProgress', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads the games of the given matches', async () => {
    mockIn.mockResolvedValue({
      data: [
        { match_id: 'm1', status: 'completed', winner_team_id: 'a' },
        { match_id: 'm1', status: 'completed', winner_team_id: 'a' },
      ],
      error: null,
    });
    const progress = await LiveScoredMatchesService.fetchLiveProgress(['m1', 'm2']);
    expect(mockIn).toHaveBeenCalledWith('match_id', ['m1', 'm2']);
    expect(progress.get('m1')?.isDecided).toBe(true);
    expect(progress.has('m2')).toBe(false);
  });

  it('asks for nothing with no matches', async () => {
    expect((await LiveScoredMatchesService.fetchLiveProgress([])).size).toBe(0);
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it('throws a failed read', async () => {
    mockIn.mockResolvedValue({
      data: null,
      error: { message: 'nope', code: '42P01', details: null, hint: null },
    });
    await expect(LiveScoredMatchesService.fetchLiveProgress(['m1'])).rejects.toThrow(DatabaseError);
  });
});
