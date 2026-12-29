import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import LeagueParityCard from '../LeagueParityCard';

const parity = (parityIndex: number) => ({
  parityIndex,
  standardDeviation: 7.5,
  topBottomGap: 31.2,
  ratedTeams: 10,
  competitiveTeams: 9,
});

describe('LeagueParityCard', () => {
  it('shows the index, its three detail stats and the team count', () => {
    render(<LeagueParityCard parity={parity(72)} totalTeams={14} />);

    expect(screen.getByText('72')).toBeInTheDocument();
    expect(screen.getByText('7.5')).toBeInTheDocument();
    expect(screen.getByText('31.2')).toBeInTheDocument();
    expect(screen.getByText('9 of 10')).toBeInTheDocument();
    // Poster title on the paper page (paper.css .paper-title).
    expect(screen.getByRole('heading', { name: 'League Parity' })).toHaveClass('paper-title');
  });

  it('compares rated teams only and counts the unrated field separately', () => {
    render(
      <LeagueParityCard
        parity={{ ...parity(100), ratedTeams: 4, competitiveTeams: 4 }}
        totalTeams={32}
      />
    );
    expect(screen.getByText('4 of 4')).toBeVisible();
    expect(screen.getByText('rated teams within 10 points of average')).toBeVisible();
    expect(screen.getByText('28 unrated')).toBeVisible();
    expect(screen.queryByText(/Competitive/)).toBeNull();
  });

  // Each band gets its own word and a colour that reads on light and dark.
  it.each([
    [85, 'Very High', 'text-emerald-600', 'dark:text-emerald-400'],
    [65, 'High', 'text-blue-600', 'dark:text-blue-400'],
    [45, 'Moderate', 'text-amber-600', 'dark:text-amber-400'],
    [25, 'Low', 'text-red-600', 'dark:text-red-400'],
    [5, 'Very Low', 'text-red-600', 'dark:text-red-400'],
  ])('describes an index of %i as %s', (index, label, light, dark) => {
    render(<LeagueParityCard parity={parity(index)} totalTeams={10} />);

    expect(screen.getByText(label)).toHaveClass(light, dark);
  });

  it('fills the bar to the index', () => {
    const { container } = render(<LeagueParityCard parity={parity(60)} totalTeams={10} />);

    expect(container.querySelector('[style*="width: 60%"]')).toBeInTheDocument();
  });

  // The two ends of the bar were 11px, under the 12px floor for text a reader needs.
  it('labels the ends of the bar at 12px', () => {
    render(<LeagueParityCard parity={parity(60)} totalTeams={10} />);

    const ends = screen.getByText('Lopsided').parentElement;
    expect(ends).toHaveTextContent('LopsidedEven');
    expect(ends).toHaveClass('text-xs');
    expect(ends).not.toHaveClass('text-2xs');
  });
});
