import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SeasonBreakdown } from '@/types/teamAdvancedStats';

const mocks = vi.hoisted(() => ({
  breakdown: {
    advancedStats: null as { seasons: SeasonBreakdown[] } | null,
    isLoading: false,
    error: null as Error | null,
  },
}));

vi.mock('@/hooks/teams/seasonBreakdown', () => ({
  useTeamSeasonBreakdown: () => mocks.breakdown,
}));

import LastSeasonCards from '../LastSeasonCards';

const season = (overrides: Partial<SeasonBreakdown> = {}): SeasonBreakdown =>
  ({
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
  }) as SeasonBreakdown;

const renderCards = () => render(<LastSeasonCards teamId="t-1" fallback={<p>Current cards</p>} />);

describe('LastSeasonCards', () => {
  beforeEach(() => {
    mocks.breakdown = { advancedStats: null, isLoading: false, error: null };
  });

  it('labels last season by name and shows its record and stored Power Score', () => {
    mocks.breakdown.advancedStats = { seasons: [season()] };
    renderCards();

    expect(screen.getByText('Last season · Fall 2026')).toBeInTheDocument();
    expect(screen.getByText('12-4')).toBeInTheDocument();
    expect(screen.getByText('71.3')).toBeInTheDocument();
    expect(screen.getByText('Competitive')).toBeInTheDocument();
    // No standings rank is stored for a past season, so none is shown.
    expect(screen.queryByText(/Ranking/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Current cards')).not.toBeInTheDocument();
  });

  it('adds the stored finish when there is one', () => {
    mocks.breakdown.advancedStats = { seasons: [season({ isChampion: true, playoffRank: 1 })] };
    renderCards();

    expect(screen.getByText('Last season · Fall 2026 · Champion')).toBeInTheDocument();
  });

  it('skips a season row with no result yet (a season just begun)', () => {
    mocks.breakdown.advancedStats = {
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
    };
    renderCards();

    expect(screen.getByText('Last season · Fall 2026')).toBeInTheDocument();
    expect(screen.queryByText(/Winter 2027/)).not.toBeInTheDocument();
  });

  it('says first season for a team with no past season', () => {
    mocks.breakdown.advancedStats = null;
    renderCards();

    expect(screen.getByText('First season — no results yet')).toBeInTheDocument();
    expect(screen.queryByText(/Last season/)).not.toBeInTheDocument();
  });

  it('keeps the current cards when the past seasons cannot be read', () => {
    mocks.breakdown.error = new Error('read failed');
    renderCards();

    expect(screen.getByText('Current cards')).toBeInTheDocument();
    expect(screen.queryByText(/First season/)).not.toBeInTheDocument();
  });

  it('holds the space while it loads', () => {
    mocks.breakdown.isLoading = true;
    const { container } = renderCards();

    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText(/First season/)).not.toBeInTheDocument();
  });
});
