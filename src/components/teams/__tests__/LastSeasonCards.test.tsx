import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { TeamSeasonResult } from '@/types/teamAdvancedStats';

import LastSeasonCards from '../LastSeasonCards';

const season = (overrides: Partial<TeamSeasonResult> = {}): TeamSeasonResult => ({
  seasonId: 's-fall',
  seasonName: 'Fall 2026',
  divisionName: 'Competitive',
  matchWins: 12,
  matchLosses: 4,
  powerScore: 71.25,
  playoffRank: null,
  isChampion: false,
  isRunnerUp: false,
  ...overrides,
});

const renderCards = ({
  seasons,
  isLoading = false,
  error = null,
}: {
  seasons?: TeamSeasonResult[];
  isLoading?: boolean;
  error?: unknown;
} = {}) =>
  render(
    <LastSeasonCards
      seasons={seasons}
      isLoading={isLoading}
      error={error}
      fallback={<p>Current cards</p>}
    />
  );

describe('LastSeasonCards', () => {
  it('labels last season by name and shows its record and stored Power Score', () => {
    renderCards({ seasons: [season()] });

    expect(screen.getByText('Last season · Fall 2026')).toBeInTheDocument();
    expect(screen.getByText('12-4')).toBeInTheDocument();
    expect(screen.getByText('71.3')).toBeInTheDocument();
    expect(screen.getByText('Competitive')).toBeInTheDocument();
    // No standings rank is stored for a past season, so none is shown.
    expect(screen.queryByText(/Ranking/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Current cards')).not.toBeInTheDocument();
  });

  it('shows a dash, not 0.0, for a season with results but no stored Power Score', () => {
    renderCards({ seasons: [season({ powerScore: null })] });

    expect(screen.getByText('12-4')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('0.0')).not.toBeInTheDocument();
  });

  it('adds the stored finish when there is one', () => {
    renderCards({ seasons: [season({ isChampion: true, playoffRank: 1 })] });

    expect(screen.getByText('Last season · Fall 2026 · Champion')).toBeInTheDocument();
  });

  it('skips a season row with no result yet (a season just begun)', () => {
    renderCards({
      seasons: [
        season({
          seasonId: 's-winter',
          seasonName: 'Winter 2027',
          matchWins: 0,
          matchLosses: 0,
          powerScore: null,
        }),
        season(),
      ],
    });

    expect(screen.getByText('Last season · Fall 2026')).toBeInTheDocument();
    expect(screen.queryByText(/Winter 2027/)).not.toBeInTheDocument();
  });

  it('says first season for a team with no past season', () => {
    renderCards({ seasons: [] });

    expect(screen.getByText('First season — no results yet')).toBeInTheDocument();
    expect(screen.queryByText(/Last season/)).not.toBeInTheDocument();
  });

  it('keeps the current cards when the past seasons cannot be read', () => {
    renderCards({ error: new Error('read failed') });

    expect(screen.getByText('Current cards')).toBeInTheDocument();
    expect(screen.queryByText(/First season/)).not.toBeInTheDocument();
  });

  it('holds the space while it loads', () => {
    const { container } = renderCards({ isLoading: true });

    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText(/First season/)).not.toBeInTheDocument();
  });
});
