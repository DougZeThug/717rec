import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

const { select, eq } = vi.hoisted(() => ({ select: vi.fn(), eq: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => ({ table, select }) },
}));

import { fetchChampionFlags } from '../fetchChampionFlags';

beforeEach(() => {
  select.mockReturnValue({ eq });
});

describe('fetchChampionFlags', () => {
  it('reads only the title rows, with the three columns the check needs', async () => {
    eq.mockResolvedValue({
      data: [
        { team_id: 't-1', season_id: 's-1', runner_up: false },
        { team_id: 't-2', season_id: 's-2', runner_up: true },
      ],
      error: null,
    });

    const flags = await fetchChampionFlags();

    expect(select).toHaveBeenCalledWith('team_id, season_id, runner_up');
    expect(eq).toHaveBeenCalledWith('champion', true);
    expect(flags).toEqual([
      { teamId: 't-1', seasonId: 's-1', runnerUp: false },
      { teamId: 't-2', seasonId: 's-2', runnerUp: true },
    ]);
  });

  it('reads no rows as no titles', async () => {
    eq.mockResolvedValue({ data: null, error: null });
    await expect(fetchChampionFlags()).resolves.toEqual([]);
  });

  it('throws when the read fails, so the archive names no champion', async () => {
    eq.mockResolvedValue({ data: null, error: { message: 'boom', code: '500' } });
    await expect(fetchChampionFlags()).rejects.toThrow(DatabaseError);
  });
});
