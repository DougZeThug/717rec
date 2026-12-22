import { act, render } from '@testing-library/react';
import { type FeatureBundle, LazyMotion } from 'framer-motion';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PowerScoreGauge } from '@/components/ui/power-score-gauge';
import domAnimation from '@/lib/motionFeatures';

/**
 * The Power Score ring with the real framer-motion, before and after the
 * animation features arrive. App.tsx loads them lazily (src/lib/motionFeatures.ts);
 * until then an `m` element draws its `initial` style and does not animate, so
 * the ring used to start (and stay) empty on the Team page and the Standings
 * "Detailed" cards.
 */

const flag = vi.hoisted(() => ({ loaded: false }));

// The real animatedStart and motionFeaturesLoaded, reading this test's flag.
vi.mock('@/lib/motionFeaturesLoaded', () => ({
  animatedStart: <T,>(initial: T) => (flag.loaded ? initial : false),
  motionFeaturesLoaded: () => flag.loaded,
}));

/** A slow phone: the features chunk has not arrived (and never does here). */
const neverArrives = () => new Promise<FeatureBundle>(() => undefined);

// size "md": width 64, stroke 5, so the radius is 29.5.
const CIRCUMFERENCE = 2 * Math.PI * 29.5;

const renderGauge = (
  features: React.ComponentProps<typeof LazyMotion>['features'],
  score: number | null
) =>
  render(
    <LazyMotion features={features}>
      <PowerScoreGauge score={score} />
    </LazyMotion>
  );

/**
 * How much of the ring is left undrawn, read from the progress circle. The
 * first draw sets the attribute; the animation then sets the inline style,
 * which the browser draws in its place.
 */
const undrawn = (container: HTMLElement) => {
  const ring = container.querySelectorAll('circle')[1];
  return Number.parseFloat(
    ring?.style.strokeDashoffset || (ring?.getAttribute('stroke-dashoffset') ?? '')
  );
};

beforeEach(() => {
  flag.loaded = false;
});

describe('PowerScoreGauge before the animation features arrive', () => {
  it('draws the ring at its score at once', () => {
    const { container } = renderGauge(neverArrives, 75);

    expect(undrawn(container)).toBeCloseTo(CIRCUMFERENCE * 0.25, 3);
  });

  it('draws an empty ring for a team with no score', () => {
    const { container } = renderGauge(neverArrives, null);

    expect(undrawn(container)).toBeCloseTo(CIRCUMFERENCE, 3);
  });

  // A Standings refresh changes the score of a gauge already on screen.
  it('moves the ring when the score changes on the same gauge', () => {
    const { container, rerender } = renderGauge(neverArrives, 25);
    expect(undrawn(container)).toBeCloseTo(CIRCUMFERENCE * 0.75, 3);

    rerender(
      <LazyMotion features={neverArrives}>
        <PowerScoreGauge score={75} />
      </LazyMotion>
    );

    const ring = container.querySelectorAll('circle')[1];
    expect(Number(ring?.getAttribute('stroke-dashoffset'))).toBeCloseTo(CIRCUMFERENCE * 0.25, 3);
  });

  // The test catches the old bug: the animated start, with no features to
  // animate it, leaves the ring empty whatever the score.
  it('would be empty if it used the animated start without the features', () => {
    flag.loaded = true; // claims loaded, but this LazyMotion has no features
    const { container } = renderGauge(neverArrives, 75);

    expect(undrawn(container)).toBeCloseTo(CIRCUMFERENCE, 3);
  });
});

describe('PowerScoreGauge with the animation features', () => {
  it('starts empty and fills to its score', async () => {
    flag.loaded = true;
    const { container } = renderGauge(domAnimation, 75);

    expect(undrawn(container)).toBeGreaterThan(CIRCUMFERENCE * 0.25 + 1);
    await vi.waitFor(() => expect(undrawn(container)).toBeCloseTo(CIRCUMFERENCE * 0.25, 1), {
      timeout: 3000,
    });
  });
});

describe('PowerScoreGauge when the features arrive while it is on screen', () => {
  // A gauge drawn plain on a slow phone must not stay plain for good.
  it('animates the next score change from where the plain ring stopped', async () => {
    let arrive: (features: FeatureBundle) => void = () => undefined;
    const featuresArrive = new Promise<FeatureBundle>((resolve) => {
      arrive = resolve;
    });
    const arrivesLater = () => featuresArrive;
    const { container, rerender } = renderGauge(arrivesLater, 25);
    expect(undrawn(container)).toBeCloseTo(CIRCUMFERENCE * 0.75, 3);

    flag.loaded = true;
    await act(async () => {
      arrive(domAnimation);
      // LazyMotion's own `.then` was attached first, so it runs before this.
      await featuresArrive;
    });

    rerender(
      <LazyMotion features={arrivesLater}>
        <PowerScoreGauge score={75} />
      </LazyMotion>
    );

    // At 25's offset (not empty, not jumped to 75), then animating to 75.
    expect(undrawn(container)).toBeCloseTo(CIRCUMFERENCE * 0.75, 0);
    await vi.waitFor(() => expect(undrawn(container)).toBeCloseTo(CIRCUMFERENCE * 0.25, 1), {
      timeout: 3000,
    });
  });
});
