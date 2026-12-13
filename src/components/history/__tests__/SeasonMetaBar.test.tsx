import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SeasonMetaBar from '../SeasonMetaBar';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

const season = {
  id: 's1',
  name: 'Fall 2026',
  start_date: '2026-09-03',
  end_date: '2026-11-19',
  is_active: false,
};

const row = (teamName: string, matchWins: number, gameWins: number, powerScore: number | null) => ({
  team_id: teamName,
  season_id: 's1',
  match_wins: matchWins,
  match_losses: 0,
  game_wins: gameWins,
  game_losses: 0,
  sos: null,
  power_score: powerScore,
  champion: false,
  division_name: 'Competitive',
  team_name: teamName,
  team_logo_url: null,
  team_image_url: null,
});

const seasonData = [row('Bag Boys', 9, 20, 0.71), row('Hole Punchers', 7, 24, 0.82)];

describe('SeasonMetaBar', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

  it('names the season award winners and the end date', () => {
    render(<SeasonMetaBar season={season} seasonData={seasonData} />);

    expect(screen.getByText('Bag Boys (9)')).toBeInTheDocument();
    expect(screen.getByText('Hole Punchers (82.0)')).toBeInTheDocument();
    expect(screen.getByText('Hole Punchers (24)')).toBeInTheDocument();
    expect(screen.getByText(/Season completed on/)).toBeInTheDocument();
  });

  it('moves the most-wins award to a later team with more wins', () => {
    render(
      <SeasonMetaBar season={season} seasonData={[...seasonData, row('Corn Stars', 10, 1, 0.1)]} />
    );

    expect(screen.getByText('Corn Stars (10)')).toBeInTheDocument();
  });

  it('shows nothing for a season with no rows', () => {
    const { container } = render(<SeasonMetaBar season={season} seasonData={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('leaves out the end date of a season still running, and reads a missing score as N/A', () => {
    render(
      <SeasonMetaBar
        season={{ ...season, end_date: null, is_active: true }}
        seasonData={[row('Bag Boys', 0, 0, null)]}
      />
    );

    expect(screen.getByText('Bag Boys (N/A)')).toBeInTheDocument();
    expect(screen.queryByText(/Season completed on/)).not.toBeInTheDocument();
  });

  // The award icons were raw blue, green and purple on the paper page. They
  // take the label grey now, in every theme.
  it.each([false, true])('prints the award icons in the label grey (winter %s)', (winter) => {
    theme.isWinterTheme = winter;
    render(<SeasonMetaBar season={season} seasonData={seasonData} />);

    for (const label of ['Most Wins', 'Highest Power Score', 'Most Game Wins']) {
      const icon = screen.getByText(label).parentElement?.previousElementSibling;
      expect(icon).toHaveClass('text-muted-foreground');
      expect(icon?.getAttribute('class')).not.toMatch(/\btext-(blue|green|purple)-500\b/);
    }
  });

  it('keeps the winter label and value colours', () => {
    theme.isWinterTheme = true;
    render(<SeasonMetaBar season={season} seasonData={seasonData} />);

    expect(screen.getByText('Most Wins')).toHaveClass('text-white/60');
    expect(screen.getByText('Bag Boys (9)')).toHaveClass('text-white');
  });
});
