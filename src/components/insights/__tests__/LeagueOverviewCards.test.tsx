import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import LeagueOverviewCards from '../LeagueOverviewCards';

const overview = {
  totalTeams: 24,
  totalMatches: 180,
  avgPowerScore: 51.2,
  avgWinPct: 50,
  medianPowerScore: 49.8,
};

describe('LeagueOverviewCards', () => {
  it('shows the four league numbers', () => {
    render(<LeagueOverviewCards overview={overview} />);

    expect(screen.getByText('24')).toBeInTheDocument();
    expect(screen.getByText('180')).toBeInTheDocument();
    expect(screen.getByText('51.2')).toBeInTheDocument();
    expect(screen.getByText('Median: 49.8')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  // The icons sat in blue, amber, purple and green circles on the paper page.
  // They print in the label grey now, with no coloured circle.
  it('prints each icon in the label grey with no coloured circle', () => {
    render(<LeagueOverviewCards overview={overview} />);

    for (const title of ['Teams', 'Matches Played', 'Avg Power Score', 'Avg Win Rate']) {
      const circle = screen.getByRole('heading', { name: title }).parentElement
        ?.previousElementSibling as HTMLElement;
      expect(circle.querySelector('svg')).toHaveClass('text-muted-foreground');
      expect(circle.className).not.toMatch(/\bbg-(blue|amber|purple|green)-/);
    }
  });

  it('prints the card labels as paper caps', () => {
    render(<LeagueOverviewCards overview={overview} />);

    expect(screen.getByRole('heading', { name: 'Teams' })).toHaveClass('paper-caps');
  });
});
