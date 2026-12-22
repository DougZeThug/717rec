import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type FeatureBundle, LazyMotion } from 'framer-motion';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import MobileMenu from '@/components/layout/navbar/MobileMenu';
import domAnimation from '@/lib/motionFeatures';

/**
 * The phone menu with the real framer-motion, before and after the animation
 * features arrive. App.tsx loads them lazily (src/lib/motionFeatures.ts); until
 * then an `m` element draws its `initial` style and does not animate, so the
 * panel used to open at opacity 0 and no height: an invisible menu.
 */

const flag = vi.hoisted(() => ({ loaded: false }));

// The real animatedStart and motionFeaturesLoaded, reading this test's flag.
vi.mock('@/lib/motionFeaturesLoaded', () => ({
  animatedStart: <T,>(initial: T) => (flag.loaded ? initial : false),
  motionFeaturesLoaded: () => flag.loaded,
}));

vi.mock('@/components/layout/navbar/NavActions', () => ({
  default: () => <div data-testid="nav-actions" />,
}));

vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false }),
}));

/** A slow phone: the features chunk has not arrived (and never does here). */
const neverArrives = () => new Promise<FeatureBundle>(() => undefined);

const renderMenu = (features: React.ComponentProps<typeof LazyMotion>['features']) =>
  render(
    <LazyMotion features={features}>
      <MemoryRouter initialEntries={['/']}>
        <MobileMenu />
      </MemoryRouter>
    </LazyMotion>
  );

const trigger = () => screen.getByRole('button', { name: /menu/i });
const panel = () => document.getElementById('mobile-navigation-panel');

/**
 * What the reader sees: the panel is drawn fully, not faded out or folded
 * shut. (framer-motion writes a hidden opacity as 0.001, not 0.)
 */
const expectShown = (element: HTMLElement | null) => {
  expect(element).toBeInTheDocument();
  expect(Number(element?.style.opacity || '1')).toBe(1);
  expect(element?.style.maxHeight).toBe('100vh');
  expect(element).toContainElement(screen.getByRole('link', { name: /standings/i }));
};

/** Faded out and folded shut: the old invisible menu. */
const expectHidden = (element: HTMLElement | null) => {
  expect(element).toBeInTheDocument();
  expect(Number(element?.style.opacity)).toBeLessThan(0.01);
  expect(Number.parseFloat(element?.style.maxHeight ?? '')).toBeLessThan(0.01);
};

beforeEach(() => {
  flag.loaded = false;
});

describe('MobileMenu before the animation features arrive', () => {
  it('opens visible at once, closes, and opens again', async () => {
    const user = userEvent.setup();
    renderMenu(neverArrives);

    for (let i = 0; i < 3; i += 1) {
      await user.click(trigger());
      expect(trigger()).toHaveAttribute('aria-expanded', 'true');
      expectShown(panel());

      // No exit animation can run, so nothing may hold the panel on screen.
      await user.click(trigger());
      expect(trigger()).toHaveAttribute('aria-expanded', 'false');
      await waitFor(() => expect(panel()).toBeNull());
    }
  });

  it('closes on Escape and on a link tap with the features missing', async () => {
    const user = userEvent.setup();
    renderMenu(neverArrives);

    await user.click(trigger());
    expectShown(panel());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());

    await user.click(trigger());
    await user.click(screen.getByRole('link', { name: /standings/i }));
    await waitFor(() => expect(panel()).toBeNull());
  });

  // The test catches the old bug: the animated start, with no features to
  // animate it, leaves the panel hidden.
  it('would be hidden if it used the animated start without the features', async () => {
    flag.loaded = true; // claims loaded, but this LazyMotion has no features
    const user = userEvent.setup();
    renderMenu(neverArrives);

    await user.click(trigger());

    expectHidden(panel());
  });
});

describe('MobileMenu with the animation features', () => {
  it('still animates open and closed once they are loaded', async () => {
    flag.loaded = true;
    const user = userEvent.setup();
    renderMenu(domAnimation);

    await user.click(trigger());
    // It starts from the hidden state and grows into view.
    expect(Number(panel()?.style.opacity)).toBeLessThan(1);
    await waitFor(() => expectShown(panel()));

    await user.click(trigger());
    await waitFor(() => expect(panel()).toBeNull());
  });

  it('stays visible when they arrive while the menu is open, then closes', async () => {
    let arrive: (features: FeatureBundle) => void = () => undefined;
    const features = new Promise<FeatureBundle>((resolve) => {
      arrive = resolve;
    });
    const user = userEvent.setup();
    renderMenu(() =>
      features.then((bundle) => {
        flag.loaded = true; // as loadMotionFeatures does
        return bundle;
      })
    );

    await user.click(trigger());
    expectShown(panel());

    arrive(domAnimation);
    await waitFor(() => expect(flag.loaded).toBe(true));
    // A frame or two for the late animation to settle.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expectShown(panel());

    await user.click(trigger());
    await waitFor(() => expect(panel()).toBeNull());
  });
});
