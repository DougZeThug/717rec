import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { useHomeLoadFailures } from '../useHomeLoadFailures';

const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

const wrapperFor =
  (client: QueryClient) =>
  ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

describe('useHomeLoadFailures', () => {
  it('counts a read the page uses that failed with nothing to show', async () => {
    const client = makeClient();
    const { result } = renderHook(
      () => {
        useQuery({ queryKey: ['down'], queryFn: () => Promise.reject(new Error('x')) });
        useQuery({ queryKey: ['up'], queryFn: () => Promise.resolve('ok') });
        return useHomeLoadFailures();
      },
      { wrapper: wrapperFor(client) }
    );

    await waitFor(() => expect(result.current.failedCount).toBe(1));
  });

  // A failed refresh keeps its data on screen, so it is not counted.
  it('does not count a failed refresh that kept its data', async () => {
    const client = makeClient();
    let fail = false;
    const { result } = renderHook(
      () => {
        // Read during render: TanStack re-renders only for fields it saw used.
        const { data, isError, refetch } = useQuery({
          queryKey: ['refresh'],
          queryFn: () => (fail ? Promise.reject(new Error('x')) : Promise.resolve('ok')),
        });
        return { data, isError, refetch, failedCount: useHomeLoadFailures().failedCount };
      },
      { wrapper: wrapperFor(client) }
    );

    await waitFor(() => expect(result.current.data).toBe('ok'));
    fail = true;
    await result.current.refetch();

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBe('ok');
    expect(result.current.failedCount).toBe(0);
  });

  // A read no page shows any more (a section that unmounted) is not counted.
  it('does not count a failed read nothing on the page uses', async () => {
    const client = makeClient();
    await client
      .fetchQuery({ queryKey: ['gone'], queryFn: () => Promise.reject(new Error('x')) })
      .catch(() => undefined);

    const { result } = renderHook(() => useHomeLoadFailures(), { wrapper: wrapperFor(client) });

    expect(result.current.failedCount).toBe(0);
  });
});
