import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from '@/App';

/**
 * The first page starts the analytics and install scripts, so a page whose code
 * never arrives would keep them away for the whole visit. App has a time limit
 * for that case.
 */

vi.mock('@/contexts/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/components/layout/Navbar', () => ({ default: () => null }));
vi.mock('@/components/navigation/AppNavigation', () => ({ default: () => null }));
vi.mock('@/components/layout/Footer', () => ({ default: () => null }));
// The page's code is still on its way, for ever.
vi.mock('@/pages/Index', () => new Promise(() => undefined));

const thirdPartyScripts = () =>
  Array.from(
    document.querySelectorAll('script[src^="https://"]'),
    (tag) => new URL(tag.getAttribute('src') ?? '').hostname
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('PROD', true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  document.querySelectorAll('script[src^="https://"]').forEach((tag) => tag.remove());
});

describe('third-party scripts when the first page never arrives', () => {
  it('load after 15 seconds', () => {
    render(<App />);
    expect(screen.getByText('Loading page...')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(14_999);
    });
    expect(thirdPartyScripts()).toEqual([]);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByText('Loading page...')).toBeInTheDocument();
    expect(thirdPartyScripts()).toEqual(['www.googletagmanager.com', 'progressier.app']);
  });
});
