import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getLeagueTimeUtc } from '@/utils/timezone';

import { useSeasonPhase } from '../useSeasonPhase';

const fetchActive = vi.hoisted(() => vi.fn());
const fetchPlayoffs = vi.hoisted(() => vi.fn());

vi.mock('@/services/seasons/SeasonQueryService', () => ({
  SeasonQueryService: { fetchActiveSeason: fetchActive, fetchPlayoffActiveSeason: fetchPlayoffs },
}));

const renderPhase = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useSeasonPhase(), { wrapper }).result;
};

const never = () => new Promise(() => undefined);

describe('useSeasonPhase', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(getLeagueTimeUtc(2026, 12, 22, 12, 0));
    fetchActive.mockResolvedValue(null);
    fetchPlayoffs.mockResolvedValue(null);
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    vi.useRealTimers();
  });

  it.each(['2026-11-05', '2026-12-22'])(
    'is the season from its first day on (%s), and never asks for the playoffs',
    async (start_date) => {
      fetchActive.mockResolvedValue({ start_date });
      const result = renderPhase();
      await waitFor(() => expect(result.current.phase).toBe('season'));

      expect(result.current).toEqual({
        phase: 'season',
        activeStart: start_date,
        nextStart: null,
        isLoading: false,
      });
      expect(fetchPlayoffs).not.toHaveBeenCalled();
    }
  );

  it('is the playoffs when no season is active and one has its playoffs on', async () => {
    fetchPlayoffs.mockResolvedValue({ start_date: '2026-08-20' });
    const result = renderPhase();

    await waitFor(() => expect(result.current.phase).toBe('playoffs'));
    expect(result.current).toMatchObject({ activeStart: null, isLoading: false });
  });

  it('is between seasons when neither is on, with the date the Join page prints', async () => {
    const result = renderPhase();

    await waitFor(() => expect(result.current.phase).toBe('between'));
    expect(result.current).toEqual({
      phase: 'between',
      activeStart: null,
      nextStart: '2027-01-07',
      isLoading: false,
    });
  });

  it('knows no next date once that one is over', async () => {
    vi.setSystemTime(getLeagueTimeUtc(2027, 1, 8, 9, 0));
    const result = renderPhase();

    await waitFor(() => expect(result.current.phase).toBe('between'));
    expect(result.current.nextStart).toBeNull();
  });

  describe('with the next season active before its first day', () => {
    beforeEach(() => {
      fetchActive.mockResolvedValue({ start_date: '2027-01-14' });
    });

    it('is still between seasons, and takes the date of that season', async () => {
      const result = renderPhase();

      await waitFor(() => expect(result.current.phase).toBe('between'));
      expect(result.current).toMatchObject({ activeStart: '2027-01-14', nextStart: '2027-01-14' });
    });

    it('is still the playoffs while they run', async () => {
      fetchPlayoffs.mockResolvedValue({ start_date: '2026-08-20' });
      const result = renderPhase();

      await waitFor(() => expect(result.current.phase).toBe('playoffs'));
    });
  });

  it('does not know while either read is in flight', async () => {
    fetchActive.mockImplementation(never);
    expect(renderPhase().current).toMatchObject({ phase: 'unknown', isLoading: true });

    fetchActive.mockResolvedValue(null);
    fetchPlayoffs.mockImplementation(never);
    const result = renderPhase();
    await waitFor(() => expect(fetchPlayoffs).toHaveBeenCalled());
    expect(result.current).toMatchObject({ phase: 'unknown', isLoading: true });
  });

  it.each([
    ['the season', fetchActive],
    ['the playoffs', fetchPlayoffs],
  ])('does not know, and does not wait, when the read of %s failed', async (_name, read) => {
    read.mockRejectedValue(new Error('boom'));
    const result = renderPhase();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.phase).toBe('unknown');
  });

  it('does not wait offline, where the read is paused', () => {
    onlineManager.setOnline(false);

    expect(renderPhase().current).toMatchObject({ phase: 'unknown', isLoading: false });
    expect(fetchActive).not.toHaveBeenCalled();
  });
});
