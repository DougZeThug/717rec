import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type FeatureBundle, LazyMotion } from 'framer-motion';
import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TeamsDivisionSection } from '@/components/teams/TeamsDivisionSection';
import domAnimation from '@/lib/motionFeatures';
import { loadMotionFeatures } from '@/lib/motionFeaturesLoaded';
import type { Team } from '@/types';

/**
 * A Teams page division with the real framer-motion, before and after the
 * animation features arrive. App.tsx loads them lazily; until then an `m`
 * element draws its `initial` style and does not animate, so a division tapped
 * open on a slow phone (or after the download failed) stayed blank: no height,
 * opacity 0.
 */

vi.mock('@/components/teams/TeamList', () => ({
  TeamList: ({ teams }: { teams: Team[] }) => (
    <ul>
      {teams.map((team) => (
        <li key={team.id}>{team.name}</li>
      ))}
    </ul>
  ),
}));

const teams = [
  { id: 't-1', name: 'Rail Riders' },
  { id: 't-2', name: 'Bag Bandits' },
] as unknown as Team[];

/** The Teams page owns the open state; this stands in for it. */
const Division = () => {
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <TeamsDivisionSection
      divisionName="Competitive"
      teams={teams}
      isExpanded={isExpanded}
      scrollIntoViewOnExpand={false}
      onToggleExpand={() => setIsExpanded((open) => !open)}
      onEditTeam={vi.fn()}
      onDeleteTeam={vi.fn()}
      isLoading={false}
      viewMode="grid"
    />
  );
};

/** A slow phone, or a failed download: the features never arrive here. */
const neverArrives = () => new Promise<FeatureBundle>(() => undefined);

const renderDivision = (features: React.ComponentProps<typeof LazyMotion>['features']) =>
  render(
    <LazyMotion features={features}>
      <Division />
    </LazyMotion>
  );

const header = () => screen.getByRole('button', { name: /Competitive/ });
const panel = () => document.getElementById(header().getAttribute('aria-controls') ?? '');

/** Drawn fully: not faded out (framer-motion writes a hidden opacity as 0.001) or folded shut. */
const expectShown = (element: HTMLElement | null) => {
  expect(element).toBeInTheDocument();
  expect(Number(element?.style.opacity || '1')).toBe(1);
  expect(element?.style.height).not.toBe('0px');
  expect(element).toHaveTextContent('Rail Riders');
};

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

describe('TeamsDivisionSection before the animation features arrive', () => {
  it('opens visible at once, closes, and opens again', async () => {
    const user = userEvent.setup();
    renderDivision(neverArrives);

    for (let i = 0; i < 2; i += 1) {
      await user.click(header());
      expect(header()).toHaveAttribute('aria-expanded', 'true');
      expectShown(panel());

      // No exit animation can run, so nothing may hold the teams on screen.
      await user.click(header());
      expect(header()).toHaveAttribute('aria-expanded', 'false');
      await waitFor(() => expect(panel()).toBeNull());
    }
  });
});

// Last on purpose: once loaded, the features stay loaded for this file.
describe('TeamsDivisionSection with the animation features', () => {
  it('still grows open from hidden once they are loaded', async () => {
    await loadMotionFeatures(() => Promise.resolve({ default: domAnimation }));
    const user = userEvent.setup();
    renderDivision(domAnimation);

    await user.click(header());
    // It starts from the hidden state and fades into view.
    expect(Number(panel()?.style.opacity)).toBeLessThan(1);
    await waitFor(() => expect(Number(panel()?.style.opacity)).toBe(1));
    expect(panel()).toHaveTextContent('Rail Riders');
  });
});
