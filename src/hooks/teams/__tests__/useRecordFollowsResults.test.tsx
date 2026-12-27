import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

import { useRecordFollowsResults } from '../useRecordFollowsResults';

const result = (id: string, winnerId: string) =>
  ({ id, winnerId, team1_game_wins: 2, team2_game_wins: 0 }) as Match;

const setup = () => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue();
  const view = renderHook(
    ({ matches, isLoading }: { matches: Match[]; isLoading: boolean }) =>
      useRecordFollowsResults(matches, isLoading),
    {
      initialProps: { matches: [] as Match[], isLoading: true },
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );
  return { ...view, keys: () => invalidate.mock.calls.map(([filters]) => filters?.queryKey) };
};

describe('useRecordFollowsResults', () => {
  it('reads nothing again for the first list, or for the same results', () => {
    const { rerender, keys } = setup();
    rerender({ matches: [result('m-1', 't-1')], isLoading: false });
    rerender({ matches: [result('m-1', 't-1')], isLoading: false });

    expect(keys()).toEqual([]);
  });

  it.each([
    ['a new result arrives', [result('m-1', 't-1'), result('m-2', 't-2')]],
    ['a result is corrected', [result('m-1', 't-2')]],
  ])('reads the record and the rank again when %s', (_what, next) => {
    const { rerender, keys } = setup();
    rerender({ matches: [result('m-1', 't-1')], isLoading: false });
    rerender({ matches: next, isLoading: false });

    expect(keys()).toEqual([['team-details'], ['teams']]);
  });
});
