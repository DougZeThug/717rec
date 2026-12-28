import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import type { SeasonCardSource } from '@/types/seasonCard';

const fetchSeasonCardSource = vi.fn();
const useTeamsQuery = vi.fn();
vi.mock('@/services/seasonCard/fetchSeasonCardSource', () => ({
  fetchSeasonCardSource: (...args: unknown[]) => fetchSeasonCardSource(...args),
}));
vi.mock('../useTeamsQuery', () => ({ useTeamsQuery: () => useTeamsQuery() }));

import { useSeasonCard } from '../useSeasonCard';

const season = {
  id: 'fall',
  name: 'Fall 2026',
  startDate: '2026-10-01',
  isOver: true,
  divisionName: 'Recreational',
  matchWins: 0,
  matchLosses: 1,
  playoffRank: null,
  isChampion: false,
  isRunnerUp: false,
};
const source: SeasonCardSource = {
  seasons: [season],
  season,
  matches: [
    {
      id: 'm1',
      seasonId: 'fall',
      opponentId: 'dogs',
      result: 'L',
      games: [0, 2],
      date: '2026-10-02T00:30:00+00:00',
      playoff: null,
    },
  ],
  champions: {},
  droppedOut: [],
  editions: [],
  brackets: {},
};
const teams = [
  { id: 'us', name: 'Corn Kitties', divisionName: 'Recreational' },
  { id: 'dogs', name: 'Hole Enchilada Dogs', divisionName: 'Hidden', logoUrl: 'dogs.webp' },
];

const run = (first = 'last') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(({ name }) => useSeasonCard('us', name), {
    wrapper,
    initialProps: { name: first },
  });
};

it('builds the card from the stored season and today’s team list', async () => {
  fetchSeasonCardSource.mockResolvedValue(source);
  useTeamsQuery.mockReturnValue({ data: teams, error: null });
  const { result } = run();
  await waitFor(() => expect(result.current.result?.kind).toBe('card'));
  expect(fetchSeasonCardSource).toHaveBeenCalledWith('us', 'last');
  const card = result.current.result?.kind === 'card' ? result.current.result.card : null;
  expect(card?.matches[0]).toMatchObject({
    opponentName: 'Hole Enchilada Dogs',
    opponentLogoUrl: 'dogs.webp',
  });
  // Compare lists no Hidden team, so no choice links there.
  expect(card?.options.every((option) => option.link === null)).toBe(true);
});

it('gives the error only when there is no card to show', async () => {
  fetchSeasonCardSource.mockRejectedValue(new Error('down'));
  useTeamsQuery.mockReturnValue({ data: teams, error: null });
  const { result } = run();
  await waitFor(() => expect(result.current.error).toEqual(new Error('down')));
  expect(result.current.result).toBeNull();
});

it('keeps the card when the address changes from the last season to its id', async () => {
  fetchSeasonCardSource.mockReset().mockResolvedValueOnce(source);
  useTeamsQuery.mockReturnValue({ data: teams, error: null });
  const { result, rerender } = run();
  await waitFor(() => expect(result.current.result?.kind).toBe('card'));
  fetchSeasonCardSource.mockReturnValue(new Promise(() => undefined));
  rerender({ name: 'fall' });
  expect(result.current.result?.kind).toBe('card');
  // Another season is another card: nothing of this one stands in for it.
  rerender({ name: 'spring' });
  expect(result.current.result).toBeNull();
});
