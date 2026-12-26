import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockBatchUpdate } = vi.hoisted(() => ({ mockBatchUpdate: vi.fn() }));

vi.mock('@/services/teamSeasonStats/updates', () => ({ batchUpdateSeasonStats: mockBatchUpdate }));
vi.mock('@/utils/logger', () => ({ dbLog: vi.fn(), errorLog: vi.fn() }));

import type { TeamUpdate } from '@/services/teamSeasonStats/types';
import { DatabaseError, PartialSaveError } from '@/types/errors';

import { useUpdateSeasonStats } from '../useUpdateSeasonStats';

const update = (team_id: string): TeamUpdate => ({
  team_id,
  season_id: 's1',
  division_name: 'Competitive',
  playoff_rank: 1,
});

const save = async (updates: TeamUpdate[]) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const { result } = renderHook(() => useUpdateSeasonStats(), {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client }, children),
  });
  const outcome = await act(() => result.current.updateStats(updates));
  expect(result.current.isUpdating).toBe(false);
  return { outcome, invalidate };
};

describe('useUpdateSeasonStats', () => {
  beforeEach(() => {
    mockBatchUpdate.mockReset();
  });

  it('saves, reads the season again and reports no failed team', async () => {
    mockBatchUpdate.mockResolvedValue(undefined);
    const { outcome, invalidate } = await save([update('t1'), update('t2')]);

    expect(outcome).toEqual({ failedTeamIds: [] });
    expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: ['season-data', 's1'] });
  });

  it('does nothing for an empty list', async () => {
    const { outcome } = await save([]);

    expect(outcome).toEqual({ failedTeamIds: [] });
    expect(mockBatchUpdate).not.toHaveBeenCalled();
  });

  // Some teams are stored and some are not: the screen must show which.
  it('names the teams that failed, and still reads the season again', async () => {
    mockBatchUpdate.mockRejectedValue(new PartialSaveError(['t2'], new DatabaseError('db down')));
    const { outcome, invalidate } = await save([update('t1'), update('t2')]);

    expect(outcome.failedTeamIds).toEqual(['t2']);
    expect(outcome.reason).toBeTruthy();
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('counts every team as failed on an unknown error', async () => {
    mockBatchUpdate.mockRejectedValue(new Error('boom'));
    const { outcome } = await save([update('t1'), update('t2')]);

    expect(outcome.failedTeamIds).toEqual(['t1', 't2']);
  });
});
