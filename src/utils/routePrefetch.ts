/**
 * Route prefetching utilities for faster page navigation
 * Preloads lazy-loaded page chunks to eliminate loading delays
 */

type RouteLoader = () => Promise<unknown>;

// Route path -> loader for that route's chunk. The app root hands the loaders
// over, so this util needs no knowledge of the pages themselves.
let routeLoaders: Record<string, RouteLoader> = {};

/**
 * Hand over the route-to-loader map. Register once, when the app module loads
 * and before any render, so no prefetch can run before the map is in place.
 */
export const registerRoutePrefetchers = (loaders: Record<string, RouteLoader>): void => {
  routeLoaders = loaders;
};

/**
 * A prefetch is a nicety, so nothing waits on it and nothing reports it: a
 * chunk that fails to arrive is fetched again by the real navigation, and the
 * route error boundary owns a genuine failure. Swallowing the rejection is what
 * keeps a dropped connection from raising an unhandled promise rejection.
 */
const ignorePrefetchFailure = (loading: Promise<unknown>): void => {
  loading.catch(() => undefined);
};

// Prefetch a route by path
export const prefetchRoute = (path: string): void => {
  const prefetch = routeLoaders[path];
  if (prefetch) {
    ignorePrefetchFailure(prefetch());
  }
};

// The longest the preload waits for the open page to finish loading its data.
const SETTLE_LIMIT_MS = 15000;

/**
 * Preload the light Teams, Schedule and History chunks once the open page has
 * what it needs. The nav links still prefetch on touch, hover and focus.
 *
 * App calls it once, after the first page has rendered. `isSettled` says
 * whether that page has finished loading its own data ("no query is
 * fetching"). Until it does, or for at most SETTLE_LIMIT_MS, the preload
 * waits, so the next page's code never competes with this page's code, data
 * and images. A repeat call is harmless: a chunk is only downloaded once.
 */
export const preloadCoreRoutes = (isSettled: () => boolean = () => true): void => {
  const preloadLight = () => {
    prefetchRoute('/teams');
    prefetchRoute('/schedule');
    prefetchRoute('/history');
  };

  const startedAt = Date.now();
  const nextIdle = (run: () => void) => {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(run, { timeout: 1000 });
    } else {
      setTimeout(run, 500);
    }
  };
  const whenSettled = () => {
    if (isSettled() || Date.now() - startedAt > SETTLE_LIMIT_MS) {
      preloadLight();
      return;
    }
    nextIdle(whenSettled);
  };

  // Wait for the window 'load' event first, then for the page's own data.
  if (document.readyState === 'complete') {
    nextIdle(whenSettled);
  } else {
    window.addEventListener('load', () => nextIdle(whenSettled), { once: true });
  }
};
