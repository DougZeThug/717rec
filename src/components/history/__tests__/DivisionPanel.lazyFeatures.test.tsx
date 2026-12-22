import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type FeatureBundle, LazyMotion } from 'framer-motion';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import domAnimation from '@/lib/motionFeatures';
import { loadMotionFeatures } from '@/lib/motionFeaturesLoaded';

import DivisionPanel from '../DivisionPanel';

/**
 * A History division with the real framer-motion, before and after the
 * animation features arrive. App.tsx loads them lazily; until then an `m`
 * element draws its `initial` style and does not animate, so a division tapped
 * open on a slow phone (or after the download failed) stayed blank.
 */

// A phone: every division starts closed until it is tapped.
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => true }));

vi.mock('../HistoricalStandingsTable', () => ({
  default: ({ teams }: { teams: { team_name: string }[] }) => (
    <ol data-testid="standings">
      {teams.map((team) => (
        <li key={team.team_name}>{team.team_name}</li>
      ))}
    </ol>
  ),
}));

const team = {
  team_id: 'gold-1',
  season_id: 's1',
  match_wins: 9,
  match_losses: 3,
  game_wins: 20,
  game_losses: 8,
  sos: null,
  power_score: null,
  champion: true,
  runner_up: false,
  division_name: 'Gold',
  team_name: 'Rail Riders',
  team_logo_url: null,
  team_image_url: null,
  playoff_rank: 1,
};

/** A slow phone, or a failed download: the features never arrive here. */
const neverArrives = () => new Promise<FeatureBundle>(() => undefined);

const renderPanel = (features: React.ComponentProps<typeof LazyMotion>['features']) =>
  render(
    <LazyMotion features={features}>
      <DivisionPanel seasonId="s1" divisionName="Gold" teams={[team]} />
    </LazyMotion>
  );

const toggle = () => screen.getByRole('button', { name: 'Toggle Gold teams' });
/** The animated box around the standings (box > padding > table). */
const panel = () => screen.queryByTestId('standings')?.parentElement?.parentElement ?? null;

beforeEach(() => {
  sessionStorage.clear();
});

describe('DivisionPanel before the animation features arrive', () => {
  it('opens visible at once, closes, and opens again', async () => {
    const user = userEvent.setup();
    renderPanel(neverArrives);
    expect(panel()).toBeNull();

    for (let i = 0; i < 2; i += 1) {
      await user.click(toggle());
      expect(toggle()).toHaveAttribute('aria-expanded', 'true');
      const shown = panel();
      expect(Number(shown?.style.opacity || '1')).toBe(1);
      expect(shown?.style.height).not.toBe('0px');
      expect(shown).toHaveTextContent('Rail Riders');

      await user.click(toggle());
      await waitFor(() => expect(panel()).toBeNull());
    }
  });
});

// Last on purpose: once loaded, the features stay loaded for this file.
describe('DivisionPanel with the animation features', () => {
  it('still grows open from hidden once they are loaded', async () => {
    await loadMotionFeatures(() => Promise.resolve({ default: domAnimation }));
    const user = userEvent.setup();
    renderPanel(domAnimation);

    await user.click(toggle());
    expect(Number(panel()?.style.opacity)).toBeLessThan(1);
    await waitFor(() => expect(Number(panel()?.style.opacity)).toBe(1));
  });
});
