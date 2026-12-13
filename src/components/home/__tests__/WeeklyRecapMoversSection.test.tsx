import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { WeeklyPowerScoreTrend } from '@/types/powerScoreSnapshot';

import WeeklyRecapCard from '../WeeklyRecapCard';
import MoversSection from '../WeeklyRecapMoversSection';

const trend = (teamId: string, delta: number): WeeklyPowerScoreTrend => ({
  teamId,
  teamName: `Team ${teamId}`,
  division: 'Competitive',
  logoUrl: undefined,
  currentScore: 53.8,
  previousScore: 53.8 - delta,
  delta,
  percentChange: 0,
  currentWeek: 7,
  previousWeek: 6,
});

const renderSection = (risers: WeeklyPowerScoreTrend[], faller?: WeeklyPowerScoreTrend) =>
  render(
    <MemoryRouter>
      <MoversSection risers={risers} faller={faller} winter={false} />
    </MemoryRouter>
  );

describe('WeeklyRecapMoversSection', () => {
  it('hides a riser whose change rounds to +0.0', () => {
    renderSection([trend('a', 0.04)]);

    expect(screen.queryByText('Movers')).not.toBeInTheDocument();
  });

  it('shows a riser at the display threshold', () => {
    renderSection([trend('a', 0.05)]);

    expect(screen.getByText('Movers')).toBeInTheDocument();
    expect(screen.getByText('Team a')).toBeInTheDocument();
  });

  it('drops only the zero rows, keeping real movement', () => {
    renderSection([trend('mover', 1.2), trend('flat', 0)]);

    expect(screen.getByText('Team mover')).toBeInTheDocument();
    expect(screen.queryByText('Team flat')).not.toBeInTheDocument();
  });

  it('hides a faller whose change rounds to -0.0', () => {
    renderSection([], trend('f', -0.04));

    expect(screen.queryByText('Movers')).not.toBeInTheDocument();
  });

  it('does not render a negative-delta team as a riser', () => {
    renderSection([trend('a', -0.3)]);

    expect(screen.queryByText('Movers')).not.toBeInTheDocument();
    expect(screen.queryByText('Team a')).not.toBeInTheDocument();
  });

  it('drops negative-delta rows while keeping positive risers', () => {
    renderSection([trend('riser', 1.2), trend('notRiser', -0.3)]);

    expect(screen.getByText('Team riser')).toBeInTheDocument();
    expect(screen.queryByText('Team notRiser')).not.toBeInTheDocument();
  });

  it('hides the whole section when nothing moved', () => {
    renderSection([trend('a', 0), trend('b', 0)]);

    expect(screen.queryByText('Movers')).not.toBeInTheDocument();
  });

  it('labels the section Playoff Movers during the playoffs', () => {
    render(
      <MemoryRouter>
        <MoversSection risers={[trend('a', 1.2)]} winter={false} mode="playoffs" />
      </MemoryRouter>
    );

    expect(screen.getByText('Playoff Movers')).toBeInTheDocument();
  });

  // red-600 on the light card was 4.09:1, under the 4.5:1 AA minimum for small
  // text. The theme's text red (--destructive-text) reads in every mode.
  it('colours a faller with a red that is readable on the light card', () => {
    renderSection([], trend('f', -4));

    const delta = screen.getByText('-4.0');

    expect(delta).toHaveClass('text-destructive-text');
    expect(delta).not.toHaveClass('text-red-600', 'text-red-700');
  });

  it('colours a riser with the theme green', () => {
    renderSection([trend('r', 2.5)]);

    expect(screen.getByText('+2.5')).toHaveClass('text-success');
  });
});

describe('WeeklyRecapCard movers consistency', () => {
  const recapBase = {
    weekNumber: 7,
    mode: 'regular' as const,
    upsets: [],
    hotStreaks: [],
    hasData: false,
  };

  it('hides the entire card when the only movers round to zero', () => {
    render(
      <MemoryRouter>
        <WeeklyRecapCard data={recapBase} risers={[trend('a', 0), trend('b', 0.02)]} />
      </MemoryRouter>
    );

    expect(screen.queryByText('Weekly Recap')).not.toBeInTheDocument();
  });

  it('hides the entire card when only negative-delta risers are provided', () => {
    render(
      <MemoryRouter>
        <WeeklyRecapCard data={recapBase} risers={[trend('a', -0.3), trend('b', -0.1)]} />
      </MemoryRouter>
    );

    expect(screen.queryByText('Weekly Recap')).not.toBeInTheDocument();
  });

  it('renders the card when a mover clears the threshold', () => {
    render(
      <MemoryRouter>
        <WeeklyRecapCard data={recapBase} risers={[trend('a', 0.6)]} />
      </MemoryRouter>
    );

    expect(screen.getByText('Weekly Recap')).toBeInTheDocument();
    expect(screen.getByText('Movers')).toBeInTheDocument();
  });
});
