import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/seasons/SeasonLifecycleService', () => ({
  SeasonLifecycleService: {
    createSeason: vi.fn(),
    updateSeason: vi.fn(),
    activateSeason: vi.fn(),
    activateSeasonWithPartialArchive: vi.fn(),
    finalizePlayoffs: vi.fn(),
    archiveSeason: vi.fn(),
  },
}));

import { SeasonLifecycleService } from '@/services/seasons/SeasonLifecycleService';

import { useSeasonMutations } from '../useSeasonMutations';

const INVALIDATED_KEYS = [
  ['seasons'],
  ['matches'],
  ['teams'],
  // Read through v_team_details or the active season, so they change when the
  // active season does. Missing, they kept last season's numbers until stale.
  ['team-power-scores'],
  ['team-details'],
  ['season-opponent-history'],
  // The team page's last-season cards. Missing, an archived season did not
  // show there until the cards went stale.
  ['team-season-results'],
  // Home-page recap and movers read the active season too.
  ['weekly-recap'],
  ['weekly-power-score-trends'],
  ['careerRankings'],
  ['bracket-data'],
];

const setup = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  const { result } = renderHook(() => useSeasonMutations(), { wrapper });
  return { result, invalidateSpy };
};

// Activating changes which season the league counts as current, so every power
// score, ranking and standing read from it is now the wrong season's. Only the
// season list was being refreshed, so the projected seeds on the playoffs page
// showed the previous season's numbers under the new season's heading.
describe('useSeasonMutations.activateSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('invalidates the full set of related query keys on success', async () => {
    vi.mocked(SeasonLifecycleService.activateSeason).mockResolvedValue({
      id: 's-1',
    } as Awaited<ReturnType<typeof SeasonLifecycleService.activateSeason>>);
    const { result, invalidateSpy } = setup();

    await result.current.activateSeason.mutateAsync('s-1');

    await waitFor(() => {
      for (const key of INVALIDATED_KEYS) {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: key });
      }
    });
    expect(vi.mocked(SeasonLifecycleService.activateSeason).mock.calls[0][0]).toBe('s-1');
  });

  it('surfaces service errors so callers can toast', async () => {
    vi.mocked(SeasonLifecycleService.activateSeason).mockRejectedValue(new Error('boom'));
    const { result } = setup();
    await expect(result.current.activateSeason.mutateAsync('s-1')).rejects.toThrow('boom');
  });
});

describe('useSeasonMutations.activateSeasonWithPartialArchive', () => {
  beforeEach(() => vi.clearAllMocks());

  it('invalidates the full set of related query keys on success', async () => {
    vi.mocked(SeasonLifecycleService.activateSeasonWithPartialArchive).mockResolvedValue({
      id: 's-1',
    } as Awaited<ReturnType<typeof SeasonLifecycleService.activateSeasonWithPartialArchive>>);
    const { result, invalidateSpy } = setup();

    await result.current.activateSeasonWithPartialArchive.mutateAsync('s-1');

    await waitFor(() => {
      for (const key of INVALIDATED_KEYS) {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: key });
      }
    });
    expect(SeasonLifecycleService.activateSeasonWithPartialArchive).toHaveBeenCalled();
    expect(
      vi.mocked(SeasonLifecycleService.activateSeasonWithPartialArchive).mock.calls[0][0]
    ).toBe('s-1');
  });

  it('surfaces service errors so callers can toast', async () => {
    vi.mocked(SeasonLifecycleService.activateSeasonWithPartialArchive).mockRejectedValue(
      new Error('boom')
    );
    const { result } = setup();
    await expect(
      result.current.activateSeasonWithPartialArchive.mutateAsync('s-1')
    ).rejects.toThrow('boom');
  });
});

describe('useSeasonMutations.finalizePlayoffs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('invalidates the full set of related query keys on success', async () => {
    vi.mocked(SeasonLifecycleService.finalizePlayoffs).mockResolvedValue({
      id: 's-1',
      is_archived: true,
    } as Awaited<ReturnType<typeof SeasonLifecycleService.finalizePlayoffs>>);
    const { result, invalidateSpy } = setup();

    await result.current.finalizePlayoffs.mutateAsync({
      seasonId: 's-1',
      championTeamId: null,
      runnerUpTeamId: null,
      thirdPlaceTeamId: null,
    });

    await waitFor(() => {
      for (const key of INVALIDATED_KEYS) {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: key });
      }
    });
    expect(vi.mocked(SeasonLifecycleService.finalizePlayoffs).mock.calls[0][0]).toEqual({
      seasonId: 's-1',
      championTeamId: null,
      runnerUpTeamId: null,
      thirdPlaceTeamId: null,
    });
  });

  it('surfaces service errors so callers can toast', async () => {
    vi.mocked(SeasonLifecycleService.finalizePlayoffs).mockRejectedValue(new Error('nope'));
    const { result } = setup();
    await expect(result.current.finalizePlayoffs.mutateAsync({ seasonId: 's-1' })).rejects.toThrow(
      'nope'
    );
  });
});

describe('useSeasonMutations.archiveSeason', () => {
  beforeEach(() => vi.clearAllMocks());

  it('invalidates every key in SEASON_WIDE_QUERY_KEYS on success', async () => {
    vi.mocked(SeasonLifecycleService.archiveSeason).mockResolvedValue({
      id: 's-1',
      is_archived: true,
    } as Awaited<ReturnType<typeof SeasonLifecycleService.archiveSeason>>);
    const { result, invalidateSpy } = setup();

    await result.current.archiveSeason.mutateAsync({ id: 's-1' });

    await waitFor(() => {
      for (const key of INVALIDATED_KEYS) {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: key });
      }
    });
    expect(vi.mocked(SeasonLifecycleService.archiveSeason).mock.calls[0][0]).toBe('s-1');
  });

  it('surfaces service errors so callers can toast', async () => {
    vi.mocked(SeasonLifecycleService.archiveSeason).mockRejectedValue(new Error('archive failed'));
    const { result } = setup();
    await expect(result.current.archiveSeason.mutateAsync({ id: 's-1' })).rejects.toThrow(
      'archive failed'
    );
  });
});

describe("useSeasonMutations.updateSeason pins today's behaviour", () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends the id apart from the form fields, then refreshes the season list', async () => {
    vi.mocked(SeasonLifecycleService.updateSeason).mockResolvedValue({
      id: 's-1',
      name: 'Spring 2027',
    } as Awaited<ReturnType<typeof SeasonLifecycleService.updateSeason>>);
    const { result, invalidateSpy } = setup();

    await result.current.updateSeason.mutateAsync({
      id: 's-1',
      name: 'Spring 2027',
      start_date: '2027-03-04',
      end_date: null,
    });

    expect(SeasonLifecycleService.updateSeason).toHaveBeenCalledWith('s-1', {
      name: 'Spring 2027',
      start_date: '2027-03-04',
      end_date: null,
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['seasons'] });
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
  });

  it('surfaces service errors so callers can toast', async () => {
    vi.mocked(SeasonLifecycleService.updateSeason).mockRejectedValue(new Error('update failed'));
    const { result } = setup();
    await expect(
      result.current.updateSeason.mutateAsync({ id: 's-1', name: 'X', start_date: '2027-03-04' })
    ).rejects.toThrow('update failed');
  });
});
