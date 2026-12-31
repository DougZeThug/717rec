import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import type { CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';

const fetchSeasonCardSource = vi.fn();
vi.mock('@/services/seasonCard/fetchSeasonCardSource', () => ({
  fetchSeasonCardSource: (...args: unknown[]) => fetchSeasonCardSource(...args),
}));
vi.mock('../useTeamsQuery', () => ({ useTeamsQuery: () => ({ data: [], error: null }) }));

import { seasonCardKey, useChecksOfCard } from '../seasonCardCache';
import { useSeasonCard } from '../useSeasonCard';

const lastFinal: CardMatch = {
  id: 'final',
  seasonId: 'fall',
  opponentId: 'dogs',
  result: 'L',
  games: [1, 2],
  date: null,
  playoff: { group: 'finals', round: 2, position: 1, isFinal: true, bracketId: 'rec' },
};
// The record still says champion, with a win where the last final now is a loss.
const season: CardSeason = {
  id: 'fall',
  name: 'Fall 2026',
  startDate: '2026-10-01',
  isOver: true,
  divisionName: 'Recreational',
  matchWins: 1,
  matchLosses: 0,
  playoffRank: 1,
  isChampion: true,
  isRunnerUp: false,
};
const denied: SeasonCardSource = {
  seasons: [season],
  season,
  matches: [lastFinal],
  champions: {},
  droppedOut: [],
  editions: [],
  brackets: {},
};
const agreed: SeasonCardSource = { ...denied, matches: [{ ...lastFinal, result: 'W' }] };

/** The page beside its card, as TeamDetails has them. */
const run = (first: string | null, useCard: (name: string) => unknown = () => null) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const view = renderHook(
    ({ name }: { name: string | null }) => {
      const answer = [...useChecksOfCard('us', name).deniedSeasons].join(' ') || null;
      useCard(name ?? 'last');
      return answer;
    },
    { wrapper, initialProps: { name: first } }
  );
  return { client, ...view };
};
const useCard = (name: string) => useSeasonCard('us', name);

it('names the season once the card has its rows, and keeps it on a pinned link', async () => {
  fetchSeasonCardSource.mockReset().mockResolvedValueOnce(denied);
  const { result, rerender } = run('last', useCard);
  expect(result.current).toBeNull();
  await waitFor(() => expect(result.current).toBe('fall'));
  // A choice on the card puts the season's id in the address. The new read is
  // still on its way: the title must not come back lower down until it lands.
  fetchSeasonCardSource.mockReturnValue(new Promise(() => undefined));
  rerender({ name: 'fall' });
  expect(result.current).toBe('fall');
});

it('gives the place back when the record and the bracket agree again', async () => {
  fetchSeasonCardSource.mockReset().mockResolvedValueOnce(denied).mockResolvedValueOnce(agreed);
  const { client, result } = run('last', useCard);
  await waitFor(() => expect(result.current).toBe('fall'));
  await act(() => client.invalidateQueries({ queryKey: ['team-season-results'] }));
  await waitFor(() => expect(result.current).toBeNull());
});

it('asks the server for nothing itself, and answers null without a card', async () => {
  fetchSeasonCardSource.mockReset();
  const { client, result, rerender } = run('last');
  expect(result.current).toBeNull();
  expect(fetchSeasonCardSource).not.toHaveBeenCalled();
  act(() => {
    client.setQueryData(['team-season-results', 'us', 'card', 'last'], denied);
  });
  await waitFor(() => expect(result.current).toBe('fall'));
  rerender({ name: null });
  expect(result.current).toBeNull();
});

it('counts the record of any closed season again from the rows of the card', async () => {
  // Only the season before is wrong: one of its two wins was turned into a loss.
  const before: CardSeason = {
    ...season,
    id: 'summer',
    startDate: '2026-06-01',
    matchWins: 2,
    playoffRank: null,
    isChampion: false,
  };
  const past = (id: string, result: 'W' | 'L'): CardMatch => ({
    ...lastFinal,
    id,
    seasonId: 'summer',
    result,
    playoff: null,
  });
  const rows = {
    ...agreed,
    seasons: [season, before],
    matches: [...agreed.matches, past('one', 'W'), past('two', 'L')],
  };
  const client = new QueryClient();
  client.setQueryData(seasonCardKey('us', 'last'), rows);
  const { result } = renderHook(() => useChecksOfCard('us', 'last'), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

  expect(result.current.correctionOf('fall')).toBeNull();
  expect(result.current.correctionOf('summer')).toEqual({
    seasonId: 'summer',
    record: { wins: 1, losses: 1 },
  });
  // The league puts the first result back: the open page says so too.
  act(() => {
    client.setQueryData(seasonCardKey('us', 'last'), {
      ...rows,
      matches: [...agreed.matches, past('one', 'W'), past('two', 'W')],
    });
  });
  await waitFor(() => expect(result.current.correctionOf('summer')).toBeNull());
});

it('names an older season too, whose final was corrected', async () => {
  const older = { ...season, id: 'spring', startDate: '2026-03-01' };
  const rows = {
    ...agreed,
    seasons: [season, older],
    matches: [
      ...agreed.matches,
      ...denied.matches.map((match) => ({ ...match, id: `old-${match.id}`, seasonId: 'spring' })),
    ],
  };
  fetchSeasonCardSource.mockReset().mockResolvedValueOnce(rows);
  const { result } = run('last', useCard);
  await waitFor(() => expect(result.current).toBe('spring'));
});
