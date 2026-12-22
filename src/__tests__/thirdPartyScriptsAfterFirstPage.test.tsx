import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import App from '@/App';

/**
 * The app loads Google Analytics and the install service only when the first
 * page has settled. The gate itself is tested in routePrefetch.test.ts; this
 * file pins that App puts both scripts behind it, and loads neither before.
 */

const mockPreloadCoreRoutes = vi.fn();

vi.mock('@/utils/routePrefetch', () => ({
  prefetchRoute: vi.fn(),
  preloadCoreRoutes: (...args: unknown[]) => mockPreloadCoreRoutes(...args),
  registerRoutePrefetchers: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/components/layout/Navbar', () => ({ default: () => null }));
vi.mock('@/components/navigation/AppNavigation', () => ({ default: () => null }));
vi.mock('@/components/layout/Footer', () => ({ default: () => null }));
vi.mock('@/pages/Index', () => ({ default: () => <h1>Home Page</h1> }));

const thirdPartyScripts = () =>
  Array.from(
    document.querySelectorAll('script[src^="https://"]'),
    (tag) => new URL(tag.getAttribute('src') ?? '').hostname
  );

afterEach(() => {
  vi.unstubAllEnvs();
  document.querySelectorAll('script[src^="https://"]').forEach((tag) => tag.remove());
});

describe('third-party scripts', () => {
  it('load after the first page has settled, one tag each', async () => {
    vi.stubEnv('PROD', true);
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Home Page' })).toBeInTheDocument();

    // React runs the page's effects just after it has drawn.
    await waitFor(() => expect(mockPreloadCoreRoutes).toHaveBeenCalledTimes(1));
    expect(thirdPartyScripts()).toEqual([]);

    // The gate asks App whether the page's data is in. This page reads nothing.
    const [isSettled, onSettled] = mockPreloadCoreRoutes.mock.calls[0] as [
      () => boolean,
      () => void,
    ];
    expect(isSettled()).toBe(true);

    onSettled();
    onSettled();
    expect(thirdPartyScripts()).toEqual(['www.googletagmanager.com', 'progressier.app']);
  });
});
