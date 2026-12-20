import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const { mockFetchChampionFlags } = vi.hoisted(() => ({ mockFetchChampionFlags: vi.fn() }));
vi.mock('@/services/teamSeasonStats/fetchChampionFlags', () => ({
  fetchChampionFlags: mockFetchChampionFlags,
}));

import { useChampionFlags } from '../useChampionFlags';

const FLAGS = [
  { teamId: 't-cuzzo', seasonId: 's-fall', runnerUp: false },
  { teamId: 't-rec', seasonId: 's-spr', runnerUp: false },
];

const renderFlags = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(() => useChampionFlags(), { wrapper }) };
};

describe('useChampionFlags', () => {
  it('returns every stored title from one read', async () => {
    mockFetchChampionFlags.mockResolvedValue(FLAGS);
    const { result } = renderFlags();

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(FLAGS);
    expect(mockFetchChampionFlags).toHaveBeenCalledTimes(1);
  });

  // A score save marks the 'team-season-results' root stale, so the titles read again.
  it('keeps the titles under the team-season-results root, and reads again when it goes stale', async () => {
    mockFetchChampionFlags.mockResolvedValue(FLAGS);
    const { client, result } = renderFlags();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(client.getQueryData(['team-season-results', 'champions'])).toEqual(FLAGS);

    await client.invalidateQueries({ queryKey: ['team-season-results'] });

    expect(mockFetchChampionFlags).toHaveBeenCalledTimes(2);
  });
});
