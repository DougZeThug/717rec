import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SeasonCardSource } from '@/types/seasonCard';

const fetchSources = vi.hoisted(() => vi.fn());
vi.mock('@/services/seasonCard/fetchChampionCardSources', () => ({
  fetchChampionCardSources: (...args: unknown[]) => fetchSources(...args) as unknown,
}));

import { useTitleLines } from '../useTitleLines';

const season = {
  id: 'fall',
  name: 'Fall 2026',
  startDate: '2026-10-01',
  isOver: true,
  divisionName: 'Competitive',
  matchWins: 1,
  matchLosses: 0,
  playoffRank: 1,
  isChampion: true,
  isRunnerUp: false,
};
const source: SeasonCardSource = {
  seasons: [season],
  season,
  matches: [
    {
      id: 'p1',
      seasonId: 'fall',
      opponentId: 'owls',
      result: 'W',
      games: [2, 0],
      date: null,
      playoff: { group: 'finals', round: 1, position: 1, isFinal: true, bracketId: 'main' },
    },
  ],
  brackets: { main: { drawable: true, rounds: { finals: [1, 2] }, seeds: {} } },
  champions: { hawks: 'Competitive' },
  droppedOut: [],
  editions: [],
};
const TEAMS = [
  { id: 'hawks', name: 'Harbor Hawks' },
  { id: 'owls', name: 'Quarry Owls' },
];
const IDS = ['hawks'];

const renderLines = (
  seasonId: string | undefined = 'fall',
  ids = IDS,
  doubted?: { teamId: string; seasonId: string }[]
) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useTitleLines(seasonId, ids, TEAMS, doubted), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
};

describe('useTitleLines', () => {
  beforeEach(() => {
    fetchSources.mockReset();
  });

  it('is undefined while it reads, then names the opponents from the record book', async () => {
    fetchSources.mockResolvedValue({ hawks: source });
    const { result } = renderLines();
    expect(result.current).toBeUndefined();
    await waitFor(() =>
      expect(result.current).toEqual({
        hawks: { kind: 'story', text: 'Beat Quarry Owls for a first title.' },
      })
    );
    expect(fetchSources).toHaveBeenCalledWith('fall', IDS);
  });

  it('counts no older title that the record book denies', async () => {
    const spring = { ...season, id: 'spring', startDate: '2026-03-05' };
    fetchSources.mockResolvedValue({ hawks: { ...source, seasons: [season, spring] } });
    const known = renderLines();
    await waitFor(() =>
      expect(known.result.current?.hawks).toMatchObject({
        text: 'Beat Quarry Owls for title No. 2.',
      })
    );
    const denied = renderLines('fall', IDS, [{ teamId: 'hawks', seasonId: 'spring' }]);
    await waitFor(() =>
      expect(denied.result.current?.hawks).toMatchObject({
        text: 'Beat Quarry Owls for the title.',
      })
    );
  });

  it('is empty after a failed read, so the page says what it knows', async () => {
    fetchSources.mockRejectedValue(new Error('down'));
    const { result } = renderLines();
    await waitFor(() => expect(result.current).toEqual({}));
  });

  it('asks for nothing without a champion', () => {
    renderLines('fall', []);
    expect(fetchSources).not.toHaveBeenCalled();
  });
});
