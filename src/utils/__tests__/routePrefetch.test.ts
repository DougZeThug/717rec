import type { Mock } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { prefetchRoute, preloadCoreRoutes, registerRoutePrefetchers } from '../routePrefetch';

// Every route the nav links can prefetch. App.tsx registers one loader for each.
const MAPPED_ROUTES = [
  '/',
  '/teams',
  '/schedule',
  '/stats',
  '/playoffs',
  '/history',
  '/compare',
  '/insights',
  '/message-board',
  '/help',
  '/contact',
  '/admin',
  '/auth',
];

// The four tab-bar pages the idle preload fetches, and nothing else.
const PRELOADED_ROUTES = { '/teams': 1, '/schedule': 1, '/history': 1, '/stats': 1 };

const IDLE_DEADLINE = { didTimeout: false, timeRemaining: () => 50 } as IdleDeadline;

// How long the page's data must stay quiet before the preload starts.
const QUIET_MS = 1500;

/**
 * The browser's idle queue, under the test's control. `idle(ms)` moves the
 * clock on by `ms`, then gives each waiting callback its idle moment. The
 * preload times its quiet wait with Date.now(), which fake timers move too, so
 * no test waits in real time. A stub that ran each callback at once would
 * never let the clock move, and the preload would ask again for ever.
 */
const stubIdleQueue = () => {
  vi.useFakeTimers();
  const queued: IdleRequestCallback[] = [];
  const requestIdleCallback = vi.fn((callback: IdleRequestCallback) => {
    queued.push(callback);
    return queued.length;
  });
  vi.stubGlobal('requestIdleCallback', requestIdleCallback);
  const idle = (ms = 0) => {
    vi.advanceTimersByTime(ms);
    queued.splice(0).forEach((run) => run(IDLE_DEADLINE));
  };
  return { requestIdleCallback, queued, idle };
};

type FakeLoader = Mock<() => Promise<unknown>>;

/**
 * A loader whose chunk never arrives, and a count of how often it was asked.
 * A plain function, not a vi.fn: a spy attaches its own handler to the promise
 * it returns, which would hide the unhandled rejection these tests look for.
 */
const makeFailingLoader = () => {
  const state = { calls: 0 };
  const load = (): Promise<unknown> => {
    state.calls += 1;
    return Promise.reject(new Error('chunk failed to load'));
  };
  return { load, state };
};

/** One spy per route, registered the way App.tsx registers the real loaders. */
const registerFakeLoaders = (): Record<string, FakeLoader> => {
  const loaders: Record<string, FakeLoader> = Object.fromEntries(
    MAPPED_ROUTES.map((route) => [route, vi.fn(() => Promise.resolve({}))])
  );
  registerRoutePrefetchers(loaders);
  return loaders;
};

/** Which loaders ran, and how often. Loaders that never ran are left out. */
const callCounts = (loaders: Record<string, FakeLoader>): Record<string, number> =>
  Object.fromEntries(
    Object.entries(loaders)
      .filter(([, loader]) => loader.mock.calls.length > 0)
      .map(([route, loader]) => [route, loader.mock.calls.length])
  );

const unhandled = vi.fn();

beforeEach(() => {
  unhandled.mockClear();
  process.on('unhandledRejection', unhandled);
});

afterEach(() => {
  process.off('unhandledRejection', unhandled);
  // The registry is module state and outlives a test: empty it each time.
  registerRoutePrefetchers({});
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// Keep this first. A fresh copy of the module is loaded, so what it proves does
// not depend on test order: no loader has been registered yet.
describe('before the app registers its loaders', () => {
  it('does nothing and throws nothing', async () => {
    vi.resetModules();
    const fresh = await import('../routePrefetch');
    const { idle, queued } = stubIdleQueue();

    expect(() => fresh.prefetchRoute('/teams')).not.toThrow();
    expect(() => {
      fresh.preloadCoreRoutes();
      idle();
      idle(QUIET_MS);
    }).not.toThrow();
    // It got as far as the preload and stopped asking for idle time.
    expect(queued).toHaveLength(0);
  });
});

describe('prefetchRoute', () => {
  it('does nothing for a path with no chunk behind it', () => {
    const loaders = registerFakeLoaders();

    expect(() => prefetchRoute('/nothing-here')).not.toThrow();
    expect(callCounts(loaders)).toEqual({});
  });

  // Each route must start its own page and no other. This pins the lookup, not
  // the wiring in App.tsx, which decides what each loader imports.
  it.each(MAPPED_ROUTES)('starts the chunk load for %s, and only that one', (route) => {
    const loaders = registerFakeLoaders();

    prefetchRoute(route);

    expect(callCounts(loaders)).toEqual({ [route]: 1 });
  });

  // A prefetch is fire-and-forget, so a chunk that fails to load — offline, or
  // in a test whose environment is torn down before the import settles — used
  // to surface as an unhandled rejection with nobody to catch it.
  it('swallows a chunk that fails to load', async () => {
    const failing = makeFailingLoader();
    registerRoutePrefetchers({ '/teams': failing.load });

    expect(() => prefetchRoute('/teams')).not.toThrow();

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(failing.state.calls).toBe(1);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe('preloadCoreRoutes', () => {
  it('preloads the three light pages when the browser goes idle', () => {
    const loaders = registerFakeLoaders();
    const { requestIdleCallback, idle } = stubIdleQueue();

    preloadCoreRoutes();

    expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 1000 });
    // Nothing loads until the browser has a free moment.
    expect(callCounts(loaders)).toEqual({});

    idle();
    idle(QUIET_MS);

    // Stats and Playoffs are heavy, so they stay out of the preload.
    expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);
  });

  // On a slow phone the page's own chunks are still downloading before 'load'.
  // The preload must not start (or start its idle timeout) until then.
  it('waits for the window load event before it asks for idle time', () => {
    const loaders = registerFakeLoaders();
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
    const { requestIdleCallback, idle } = stubIdleQueue();

    try {
      preloadCoreRoutes();
      idle(QUIET_MS);

      expect(requestIdleCallback).not.toHaveBeenCalled();
      expect(callCounts(loaders)).toEqual({});

      window.dispatchEvent(new Event('load'));

      expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 1000 });
      idle();
      idle(QUIET_MS);
      expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);

      // A second load event (it should not happen) does not preload again.
      window.dispatchEvent(new Event('load'));
      idle();
      idle(QUIET_MS);
      expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);
    } finally {
      readyState.mockRestore();
    }
  });

  // Safari had no requestIdleCallback for years; the timer is the fallback.
  it('falls back to a timer where requestIdleCallback is missing', () => {
    const loaders = registerFakeLoaders();
    vi.useFakeTimers();
    const original = Reflect.get(window, 'requestIdleCallback');
    Reflect.deleteProperty(window, 'requestIdleCallback');
    const isSettled = vi.fn(() => true);

    try {
      preloadCoreRoutes(isSettled);
      vi.advanceTimersByTime(499);
      expect(isSettled).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(isSettled).toHaveBeenCalledTimes(1);

      // Quiet since 500 ms, so the check at 2000 ms is the first to see 1.5 s of it.
      vi.advanceTimersByTime(1499);
      expect(callCounts(loaders)).toEqual({});

      vi.advanceTimersByTime(1);
      expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);
    } finally {
      if (original) Reflect.set(window, 'requestIdleCallback', original);
    }
  });

  // The open page's own data comes first: the preload asks again at each idle
  // moment until no query is fetching.
  it('waits until the open page has settled', () => {
    const loaders = registerFakeLoaders();
    const { idle, queued } = stubIdleQueue();
    let settled = false;

    preloadCoreRoutes(() => settled);

    idle();
    idle(5000);
    expect(callCounts(loaders)).toEqual({});
    expect(queued).toHaveLength(1);

    settled = true;
    idle();
    idle(QUIET_MS);
    expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);
  });

  // A page loads in waves, and "nothing is fetching" is briefly true between
  // two of them. A short gap must not start the preload.
  it('does not preload while the page has been quiet for less than 1.5 seconds', () => {
    const loaders = registerFakeLoaders();
    const { idle } = stubIdleQueue();
    let settled = true;

    preloadCoreRoutes(() => settled);

    idle(); // quiet from 0 ms
    idle(QUIET_MS - 1);
    expect(callCounts(loaders)).toEqual({});

    // The next wave starts and keeps the page busy well past the 1.5 s mark.
    settled = false;
    idle(500);
    idle(5000);
    expect(callCounts(loaders)).toEqual({});
  });

  it('preloads once the page has stayed quiet for 1.5 seconds', () => {
    const loaders = registerFakeLoaders();
    const { idle } = stubIdleQueue();

    preloadCoreRoutes(() => true);

    idle();
    idle(QUIET_MS - 1);
    expect(callCounts(loaders)).toEqual({});

    idle(1);
    expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);
  });

  // App loads the analytics and install scripts here.
  it('runs the other work once, after the preload has started', () => {
    const loaders = registerFakeLoaders();
    const { idle } = stubIdleQueue();
    const onSettled = vi.fn(() => expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES));

    preloadCoreRoutes(() => true, onSettled);

    idle();
    idle(QUIET_MS - 1);
    expect(onSettled).not.toHaveBeenCalled();

    idle(1);
    idle(QUIET_MS);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('starts the quiet wait again when the page fetches in between', () => {
    const loaders = registerFakeLoaders();
    const { idle } = stubIdleQueue();
    let settled = true;

    preloadCoreRoutes(() => settled);

    idle(); // quiet from 0 ms
    idle(1000);
    settled = false;
    idle(400); // the next wave: busy at 1400 ms
    settled = true;
    idle(100); // quiet again from 1500 ms
    // Without the reset, 1.5 s of quiet since 0 ms would have preloaded here.
    expect(callCounts(loaders)).toEqual({});

    idle(QUIET_MS - 1);
    expect(callCounts(loaders)).toEqual({});

    idle(1);
    expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);
  });

  // A page that keeps fetching (a live score feed) must not hold the preload back forever.
  it('preloads anyway once the page has been busy for 15 seconds', () => {
    const loaders = registerFakeLoaders();
    vi.useFakeTimers();
    const original = Reflect.get(window, 'requestIdleCallback');
    Reflect.deleteProperty(window, 'requestIdleCallback');

    try {
      preloadCoreRoutes(() => false);
      vi.advanceTimersByTime(15000);
      expect(callCounts(loaders)).toEqual({});

      vi.advanceTimersByTime(500);
      expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);
    } finally {
      if (original) Reflect.set(window, 'requestIdleCallback', original);
    }
  });

  // The same cap holds for a page that goes quiet now and then, but never for
  // 1.5 s at a time.
  it('preloads at 15 seconds when the page is never quiet for 1.5 seconds', () => {
    const loaders = registerFakeLoaders();
    const { idle } = stubIdleQueue();
    // Asked every 500 ms: quiet, quiet, quiet, busy, and again. One second of quiet at most.
    let checks = 0;
    const isSettled = () => {
      checks += 1;
      return checks % 4 !== 0;
    };

    preloadCoreRoutes(isSettled);

    idle();
    for (let elapsed = 500; elapsed <= 15000; elapsed += 500) idle(500);
    expect(callCounts(loaders)).toEqual({});

    idle(500);
    expect(callCounts(loaders)).toEqual(PRELOADED_ROUTES);
  });

  it('swallows a preloaded chunk that fails to load', async () => {
    const failing = makeFailingLoader();
    registerRoutePrefetchers({
      '/teams': failing.load,
      '/schedule': failing.load,
      '/history': failing.load,
    });
    const { idle } = stubIdleQueue();

    expect(() => {
      preloadCoreRoutes();
      idle();
      idle(QUIET_MS);
    }).not.toThrow();

    // A real turn of the event loop, so Node reports any rejection left unhandled.
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(failing.state.calls).toBe(3);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
