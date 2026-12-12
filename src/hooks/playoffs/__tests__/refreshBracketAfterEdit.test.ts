import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockInvalidateRelated } = vi.hoisted(() => ({ mockInvalidateRelated: vi.fn() }));

vi.mock('@/hooks/matches/utils/queryCacheUtils', () => ({
  invalidateMatchRelatedQueries: mockInvalidateRelated,
}));

import { refreshBracketAfterEdit } from '../refreshBracketAfterEdit';

const keysOf = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map((call) => (call[0] as { queryKey: unknown[] }).queryKey);

describe('refreshBracketAfterEdit', () => {
  let client: QueryClient;

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockInvalidateRelated.mockImplementation(() => Promise.resolve());
  });

  it('refreshes the match screens, every bracket root and the open bracket', async () => {
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const refetch = vi.spyOn(client, 'refetchQueries');

    await refreshBracketAfterEdit(client, 'b1');

    expect(mockInvalidateRelated).toHaveBeenCalledWith(client);
    expect(keysOf(invalidate)).toEqual(
      expect.arrayContaining([
        ['brackets'],
        ['playoffs-brackets-overview'],
        ['brackets-manager-match'],
        ['loser-swap-eligibility'],
        ['loser-rearrange-board', 'b1'],
        ['edit-teams-eligibility'],
        ['bracket-info', 'b1'],
      ])
    );
    // The match refresh already covers ['bracket-data', …]; only the refetch stays.
    expect(keysOf(invalidate).some((key) => key[0] === 'bracket-data')).toBe(false);
    expect(refetch).toHaveBeenCalledWith({ queryKey: ['bracket-data', 'b1'] });
  });

  it('marks an open score editor match stale, whatever its match id', async () => {
    client.setQueryData(['brackets-manager-match', 42], { id: 42 });

    await refreshBracketAfterEdit(client, 'b1');

    expect(
      client.getQueryCache().find({ queryKey: ['brackets-manager-match', 42] })?.state.isInvalidated
    ).toBe(true);
  });

  it('leaves the single-bracket caches alone without a bracket id', async () => {
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const refetch = vi.spyOn(client, 'refetchQueries');

    await refreshBracketAfterEdit(client, null);

    expect(keysOf(invalidate).some((key) => key[0] === 'bracket-info')).toBe(false);
    // invalidateQueries calls refetchQueries itself, so check the keys only.
    const refetched = refetch.mock.calls.map(([filters]) => filters?.queryKey?.[0]);
    expect(refetched).not.toContain('bracket-data');
  });

  it('waits for the match refresh before it refreshes the bracket roots', async () => {
    let finishMatchRefresh: () => void = () => undefined;
    mockInvalidateRelated.mockReturnValue(
      new Promise<void>((resolve) => {
        finishMatchRefresh = resolve;
      })
    );
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    const done = refreshBracketAfterEdit(client, 'b1');
    await Promise.resolve();
    expect(invalidate).not.toHaveBeenCalled();

    finishMatchRefresh();
    await done;
    expect(invalidate).toHaveBeenCalled();
  });
});
