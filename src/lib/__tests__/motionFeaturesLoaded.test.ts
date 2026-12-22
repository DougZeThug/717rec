import type { FeatureBundle } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import domAnimation from '@/lib/motionFeatures';

/**
 * The loader App.tsx's `LazyMotion` fetches the animation features with, and
 * the `animatedStart` switch it flips. Each test loads the module afresh, so
 * the features start "not arrived" every time.
 */

const mocks = vi.hoisted(() => ({ errorLog: vi.fn() }));

vi.mock('@/utils/logger', () => ({ errorLog: mocks.errorLog }));

const freshModule = () => import('@/lib/motionFeaturesLoaded');

const HIDDEN = { opacity: 0, height: 0 };
const chunkError = new TypeError('Failed to fetch dynamically imported module');
const arrives = () => Promise.resolve({ default: domAnimation });

/** Records how a promise settles, so a test can check one that must not settle. */
const track = (promise: Promise<unknown>) => {
  const seen = { state: 'pending' };
  promise.then(
    () => {
      seen.state = 'resolved';
    },
    () => {
      seen.state = 'rejected';
    }
  );
  return seen;
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('animatedStart', () => {
  it('draws an element open (false) until the features arrive', async () => {
    const { animatedStart } = await freshModule();

    expect(animatedStart(HIDDEN)).toBe(false);
  });
});

describe('motionFeaturesLoaded', () => {
  it('is false until the features arrive, then true', async () => {
    const { loadMotionFeatures, motionFeaturesLoaded } = await freshModule();
    expect(motionFeaturesLoaded()).toBe(false);

    await loadMotionFeatures(arrives);

    expect(motionFeaturesLoaded()).toBe(true);
  });

  it('stays false when both tries fail', async () => {
    const { loadMotionFeatures, motionFeaturesLoaded } = await freshModule();

    const settled = track(loadMotionFeatures(() => Promise.reject(chunkError)));
    await vi.advanceTimersByTimeAsync(1000);

    expect(mocks.errorLog).toHaveBeenCalledTimes(1);
    expect(motionFeaturesLoaded()).toBe(false);
    expect(settled.state).toBe('pending');
  });
});

describe('loadMotionFeatures', () => {
  it('gives LazyMotion the features and lets elements start hidden from then on', async () => {
    const { animatedStart, loadMotionFeatures } = await freshModule();
    const importFeatures = vi.fn(arrives);

    await expect(loadMotionFeatures(importFeatures)).resolves.toBe(domAnimation);

    expect(importFeatures).toHaveBeenCalledTimes(1);
    expect(animatedStart(HIDDEN)).toBe(HIDDEN);
    expect(mocks.errorLog).not.toHaveBeenCalled();
  });

  it('fetches the real features chunk when App.tsx calls it with no argument', async () => {
    const { animatedStart, loadMotionFeatures } = await freshModule();

    await expect(loadMotionFeatures()).resolves.toBe(domAnimation);

    expect(animatedStart(HIDDEN)).toBe(HIDDEN);
  });

  it('tries once more a second later when the first download fails', async () => {
    const { animatedStart, loadMotionFeatures } = await freshModule();
    const importFeatures = vi
      .fn<() => Promise<{ default: FeatureBundle }>>()
      .mockRejectedValueOnce(chunkError)
      .mockImplementationOnce(arrives);

    const features = loadMotionFeatures(importFeatures);
    const seen = track(features);

    // The first try failed: nothing yet, and no second try before the wait.
    await vi.advanceTimersByTimeAsync(999);
    expect(importFeatures).toHaveBeenCalledTimes(1);
    expect(seen.state).toBe('pending');
    expect(animatedStart(HIDDEN)).toBe(false);

    await vi.advanceTimersByTimeAsync(1);

    await expect(features).resolves.toBe(domAnimation);
    expect(importFeatures).toHaveBeenCalledTimes(2);
    expect(animatedStart(HIDDEN)).toBe(HIDDEN);
    expect(mocks.errorLog).not.toHaveBeenCalled();
  });

  it('logs and never settles when both tries fail, so elements keep showing at once', async () => {
    const { animatedStart, loadMotionFeatures } = await freshModule();
    const importFeatures = vi
      .fn<() => Promise<{ default: FeatureBundle }>>()
      .mockRejectedValue(chunkError);

    const seen = track(loadMotionFeatures(importFeatures));
    await vi.advanceTimersByTimeAsync(1000);

    expect(importFeatures).toHaveBeenCalledTimes(2);
    expect(mocks.errorLog).toHaveBeenCalledTimes(1);
    expect(mocks.errorLog).toHaveBeenCalledWith(expect.any(String), chunkError);
    expect(animatedStart(HIDDEN)).toBe(false);

    // No third try, however long the page stays open, and never rejected:
    // LazyMotion has no error path, so a rejection would go unhandled.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(importFeatures).toHaveBeenCalledTimes(2);
    expect(seen.state).toBe('pending');
  });
});
