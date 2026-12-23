import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useActiveSeason,
  useHistoricalSeasons,
  usePlayoffActiveSeason,
  useSeasons,
} from '../useSeasons';

vi.mock('@/services/seasons/SeasonQueryService', () => ({
  SeasonQueryService: {
    fetchSeasons: vi.fn(),
    fetchActiveSeason: vi.fn(),
    fetchPlayoffActiveSeason: vi.fn(),
    fetchHistoricalSeasons: vi.fn(),
  },
}));

import { SeasonQueryService } from '@/services/seasons/SeasonQueryService';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

const activeSeason = { id: 's1', name: 'Spring 2026', is_active: true };
const inactiveSeason = { id: 's0', name: 'Fall 2025', is_active: false };

describe('useSeasons hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('useSeasons', () => {
    it('shows loading state while fetching', () => {
      (SeasonQueryService.fetchSeasons as ReturnType<typeof vi.fn>).mockReturnValue(
        new Promise(vi.fn())
      );
      const { result } = renderHook(() => useSeasons(), { wrapper: createWrapper() });
      expect(result.current.isLoading).toBe(true);
      expect(result.current.data).toBeUndefined();
    });

    it('returns all seasons on success', async () => {
      const seasons = [activeSeason, inactiveSeason];
      (SeasonQueryService.fetchSeasons as ReturnType<typeof vi.fn>).mockResolvedValue(seasons);
      const { result } = renderHook(() => useSeasons(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toEqual(seasons);
      expect(SeasonQueryService.fetchSeasons).toHaveBeenCalledTimes(1);
    });

    it('exposes error state when the service rejects', async () => {
      (SeasonQueryService.fetchSeasons as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('Failed to fetch seasons')
      );
      const { result } = renderHook(() => useSeasons(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toBeUndefined();
      expect(result.current.isError).toBe(true);
    });
  });

  describe('useActiveSeason', () => {
    it('shows loading state while fetching', () => {
      (SeasonQueryService.fetchActiveSeason as ReturnType<typeof vi.fn>).mockReturnValue(
        new Promise(vi.fn())
      );
      const { result } = renderHook(() => useActiveSeason(), { wrapper: createWrapper() });
      expect(result.current.isLoading).toBe(true);
      expect(result.current.data).toBeUndefined();
    });

    it('returns the active season on success', async () => {
      (SeasonQueryService.fetchActiveSeason as ReturnType<typeof vi.fn>).mockResolvedValue(
        activeSeason
      );
      const { result } = renderHook(() => useActiveSeason(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toEqual(activeSeason);
      expect(SeasonQueryService.fetchActiveSeason).toHaveBeenCalledTimes(1);
    });

    it('exposes error state when the service rejects', async () => {
      (SeasonQueryService.fetchActiveSeason as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('Failed to fetch active season')
      );
      const { result } = renderHook(() => useActiveSeason(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toBeUndefined();
      expect(result.current.isError).toBe(true);
    });
  });

  describe('usePlayoffActiveSeason', () => {
    it('shows loading state while fetching', () => {
      (SeasonQueryService.fetchPlayoffActiveSeason as ReturnType<typeof vi.fn>).mockReturnValue(
        new Promise(vi.fn())
      );
      const { result } = renderHook(() => usePlayoffActiveSeason(), {
        wrapper: createWrapper(),
      });
      expect(result.current.isLoading).toBe(true);
      expect(result.current.data).toBeUndefined();
    });

    it('returns the playoff-active season on success', async () => {
      (SeasonQueryService.fetchPlayoffActiveSeason as ReturnType<typeof vi.fn>).mockResolvedValue(
        activeSeason
      );
      const { result } = renderHook(() => usePlayoffActiveSeason(), {
        wrapper: createWrapper(),
      });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toEqual(activeSeason);
      expect(SeasonQueryService.fetchPlayoffActiveSeason).toHaveBeenCalledTimes(1);
    });

    it('exposes error state when the service rejects', async () => {
      (SeasonQueryService.fetchPlayoffActiveSeason as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('Failed to fetch playoff active season')
      );
      const { result } = renderHook(() => usePlayoffActiveSeason(), {
        wrapper: createWrapper(),
      });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toBeUndefined();
      expect(result.current.isError).toBe(true);
    });
  });

  it('usePlayoffActiveSeason sends nothing while it is not enabled', () => {
    const { result } = renderHook(() => usePlayoffActiveSeason({ enabled: false }), {
      wrapper: createWrapper(),
    });
    expect(result.current.isLoading).toBe(false);
    expect(SeasonQueryService.fetchPlayoffActiveSeason).not.toHaveBeenCalled();
  });

  describe('useHistoricalSeasons', () => {
    it('shows loading state while fetching', () => {
      (SeasonQueryService.fetchHistoricalSeasons as ReturnType<typeof vi.fn>).mockReturnValue(
        new Promise(vi.fn())
      );
      const { result } = renderHook(() => useHistoricalSeasons(), {
        wrapper: createWrapper(),
      });
      expect(result.current.isLoading).toBe(true);
      expect(result.current.data).toBeUndefined();
    });

    it('returns historical seasons on success', async () => {
      const historical = [inactiveSeason];
      (SeasonQueryService.fetchHistoricalSeasons as ReturnType<typeof vi.fn>).mockResolvedValue(
        historical
      );
      const { result } = renderHook(() => useHistoricalSeasons(), {
        wrapper: createWrapper(),
      });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toEqual(historical);
      expect(SeasonQueryService.fetchHistoricalSeasons).toHaveBeenCalledTimes(1);
    });

    it('exposes error state when the service rejects', async () => {
      (SeasonQueryService.fetchHistoricalSeasons as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('Failed to fetch historical seasons')
      );
      const { result } = renderHook(() => useHistoricalSeasons(), {
        wrapper: createWrapper(),
      });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.data).toBeUndefined();
      expect(result.current.isError).toBe(true);
    });
  });
});
