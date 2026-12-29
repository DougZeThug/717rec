import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

// Light mode, where the tiles used to get a pastel gradient.
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'light', resolvedTheme: 'light' }) }));

import LeagueOverviewCards from '../LeagueOverviewCards';

const overview = {
  totalTeams: 24,
  avgPowerScore: 51.2,
  avgWinPct: 50,
  medianPowerScore: 49.8,
};

describe('LeagueOverviewCards', () => {
  it('shows the four league numbers', () => {
    render(<LeagueOverviewCards overview={overview} totalMatches={180} />);

    expect(screen.getByText('24')).toBeInTheDocument();
    expect(screen.getByText('180')).toBeInTheDocument();
    expect(screen.getByText('51.2')).toBeInTheDocument();
    expect(screen.getByText('Median: 49.8')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('shows whether ties count and never guesses when results are unavailable', () => {
    const { rerender } = render(<LeagueOverviewCards overview={overview} totalMatches={3} />);
    expect(screen.getByText('Ties included')).toBeVisible();
    rerender(<LeagueOverviewCards overview={overview} totalMatches={null} />);
    expect(screen.getByText('Unavailable')).toBeVisible();
    expect(screen.getByText('—')).toBeVisible();
  });

  // The icons sat in blue, amber, purple and green circles on the paper page.
  // They print in the label grey now, with no coloured circle.
  it('prints each icon in the label grey with no coloured circle', () => {
    render(<LeagueOverviewCards overview={overview} totalMatches={180} />);

    for (const title of ['Teams', 'Matches Played', 'Avg Power Score', 'Avg Win Rate']) {
      const circle = screen.getByRole('heading', { name: title }).parentElement
        ?.previousElementSibling as HTMLElement;
      expect(circle.querySelector('svg')).toHaveClass('text-muted-foreground');
      expect(circle.className).not.toMatch(/\bbg-(blue|amber|purple|green)-/);
    }
  });

  // The tiles had blue, amber, purple and green pastel gradients in light mode.
  // They draw on the plain card colour in every theme now.
  it('draws each tile on the plain card colour, with no gradient', () => {
    render(<LeagueOverviewCards overview={overview} totalMatches={180} />);

    for (const title of ['Teams', 'Matches Played', 'Avg Power Score', 'Avg Win Rate']) {
      const tile = screen.getByRole('heading', { name: title }).parentElement?.parentElement
        ?.parentElement as HTMLElement;
      expect(tile).toHaveClass('bg-card', 'border-border');
      expect(tile.className).not.toMatch(/bg-gradient|\bfrom-|\bto-/);
    }
  });

  it('prints the card labels as paper caps', () => {
    render(<LeagueOverviewCards overview={overview} totalMatches={180} />);

    expect(screen.getByRole('heading', { name: 'Teams' })).toHaveClass('paper-caps');
  });
});
