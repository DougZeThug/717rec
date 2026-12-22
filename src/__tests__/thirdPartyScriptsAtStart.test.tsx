import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * What App loads from other companies the moment it starts, before anything is
 * drawn: the install service for its own links, and nothing for other visits.
 * App must be imported fresh, after the address and the build mode are set.
 */

const thirdPartyScripts = () =>
  Array.from(
    document.querySelectorAll('script[src^="https://"]'),
    (tag) => new URL(tag.getAttribute('src') ?? '').hostname
  );

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('PROD', true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
  document.querySelectorAll('script[src^="https://"]').forEach((tag) => tag.remove());
});

describe('third-party scripts at app start', () => {
  it('starts the install service at once for a push link', async () => {
    window.history.replaceState(null, '', '/?push=autoprompt');
    await import('@/App');
    expect(thirdPartyScripts()).toEqual(['progressier.app']);
  });

  it('loads nothing yet for an ordinary visit', async () => {
    await import('@/App');
    expect(thirdPartyScripts()).toEqual([]);
  });
});
