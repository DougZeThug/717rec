import type { FeatureBundle } from 'framer-motion';

import { errorLog } from '@/utils/logger';

/**
 * Whether the animation features (src/lib/motionFeatures.ts) have arrived, and
 * the loader App.tsx's `LazyMotion` fetches them with. A module of its own on
 * purpose: a static import of anything from motionFeatures.ts would pull the
 * features back into the startup code (the loader's dynamic import does not).
 *
 * Until they arrive an `m` element draws its `initial` style and does not
 * animate, so one that starts hidden (opacity 0, no height) stays hidden. Such
 * an element wraps its start in `animatedStart`: until then it starts at its
 * `animate` style instead (`initial={false}`), so it shows at once, with no
 * animation. Not reactive: it is read in the render that mounts the element.
 */
let loaded = false;

/** `initial` for an `m` element that starts hidden: that start once it can animate, else `false`. */
export const animatedStart = <T>(initial: T): T | false => (loaded ? initial : false);

/** Whether the features have arrived. Not reactive: read it in a render. */
export const motionFeaturesLoaded = (): boolean => loaded;

/** The wait before the one retry: a dropped connection is often back by then. */
const RETRY_DELAY_MS = 1000;

/**
 * Fetches the features, with one retry a second later. If both tries fail it
 * logs and never resolves (`LazyMotion` has no error path, so a rejection would
 * go unhandled): every `animatedStart` element keeps showing at once.
 */
export const loadMotionFeatures = (
  importFeatures: () => Promise<{ default: FeatureBundle }> = () => import('./motionFeatures')
): Promise<FeatureBundle> => {
  const attempt = () =>
    importFeatures().then((module) => {
      loaded = true;
      return module.default;
    });

  return attempt()
    .catch(() =>
      new Promise((resolve) => {
        setTimeout(resolve, RETRY_DELAY_MS);
      }).then(attempt)
    )
    .catch((error: unknown) => {
      errorLog('Animation features did not load; panels open without animation', error);
      return new Promise<FeatureBundle>(() => undefined);
    });
};
