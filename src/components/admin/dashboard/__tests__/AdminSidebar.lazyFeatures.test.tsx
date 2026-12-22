import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type FeatureBundle, LazyMotion } from 'framer-motion';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AdminSidebar from '@/components/admin/dashboard/AdminSidebar';
import domAnimation from '@/lib/motionFeatures';

/**
 * The desktop admin sidebar with the real framer-motion, before and after the
 * animation features arrive. App.tsx loads them lazily; until then an `m`
 * element keeps its first width, so Collapse hid the labels but left the
 * sidebar 240 px wide. A CSS width holds it at the target until then.
 */

const flag = vi.hoisted(() => ({ loaded: false }));

// The real animatedStart and motionFeaturesLoaded, reading this test's flag.
vi.mock('@/lib/motionFeaturesLoaded', () => ({
  animatedStart: <T,>(initial: T) => (flag.loaded ? initial : false),
  motionFeaturesLoaded: () => flag.loaded,
}));

// Polyfill ResizeObserver for jsdom (Radix ScrollArea needs it).
globalThis.ResizeObserver =
  globalThis.ResizeObserver ||
  (class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  } as unknown as typeof ResizeObserver);

vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => false }));

vi.mock('@/hooks/useTeamRequests', () => ({
  usePendingRequestsCount: () => ({ data: 0 }),
}));

// The menu, not what each section shows (see AdminSidebar.test.tsx).
vi.mock('@/components/admin/dashboard/adminSections', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../adminSections')>();
  const sections = actual.ADMIN_SECTIONS.map((section) => ({
    ...section,
    Component: () => <div data-testid={`section-${section.id}`} />,
  }));
  return {
    ...actual,
    ADMIN_SECTIONS: sections,
    findAdminSection: (id: string | undefined) => sections.find((section) => section.id === id),
  };
});

/** A slow connection, or a failed download: the features never arrive here. */
const neverArrives = () => new Promise<FeatureBundle>(() => undefined);

const renderSidebar = (features: React.ComponentProps<typeof LazyMotion>['features']) =>
  render(
    <LazyMotion features={features}>
      <MemoryRouter initialEntries={['/admin/timeslots']}>
        <AdminSidebar section="timeslots" />
      </MemoryRouter>
    </LazyMotion>
  );

const sidebar = () => document.querySelector('aside');

beforeEach(() => {
  flag.loaded = false;
});

describe('AdminSidebar before the animation features arrive', () => {
  it('holds the width at 60 px when collapsed and 240 px when expanded', async () => {
    const user = userEvent.setup();
    renderSidebar(neverArrives);
    expect(sidebar()).toHaveClass('w-[240px]!');

    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(sidebar()).toHaveClass('w-[60px]!');
    expect(sidebar()).not.toHaveClass('w-[240px]!');

    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(sidebar()).toHaveClass('w-[240px]!');
    expect(sidebar()).not.toHaveClass('w-[60px]!');
  });
});

describe('AdminSidebar with the animation features', () => {
  it('leaves the width to the animation once they are loaded', async () => {
    flag.loaded = true;
    const user = userEvent.setup();
    renderSidebar(domAnimation);

    expect(sidebar()?.style.width).toBe('240px');
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));

    expect(sidebar()).not.toHaveClass('w-[60px]!');
    expect(sidebar()).not.toHaveClass('w-[240px]!');
    await vi.waitFor(() => expect(sidebar()?.style.width).toBe('60px'), { timeout: 3000 });
  });
});
