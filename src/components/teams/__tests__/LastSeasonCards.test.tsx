import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useTeamSeasonResults } from '@/hooks/teams/useTeamSeasonResults';
import { fetchTeamSeasonResults } from '@/services/teamSeasonStats/fetchTeamSeasonResults';
import type { TeamSeasonResult } from '@/types/teamAdvancedStats';

import LastSeasonCards from '../LastSeasonCards';

vi.mock('@/services/teamSeasonStats/fetchTeamSeasonResults', () => ({
  fetchTeamSeasonResults: vi.fn(),
}));

const season = (overrides: Partial<TeamSeasonResult> = {}): TeamSeasonResult => ({
  seasonId: 's-fall',
  seasonName: 'Fall 2026',
  divisionName: 'Competitive',
  matchWins: 12,
  matchLosses: 4,
  gameWins: 26,
  gameLosses: 11,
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

/** The cards fed by the real hook, as the team page feeds them. */
const TeamPageCards = () => {
  const seasonResults = useTeamSeasonResults('t-1');
  return (
    <LastSeasonCards
      seasons={seasonResults.data}
      isLoading={seasonResults.isLoading}
      error={seasonResults.error}
      fallback={<p>Current cards</p>}
    />
  );
};

describe('LastSeasonCards', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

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
          gameWins: 0,
          gameLosses: 0,
          powerScore: null,
        }),
        season(),
      ],
    });

    expect(screen.getByText('Last season · Fall 2026')).toBeInTheDocument();
    expect(screen.queryByText(/Winter 2027/)).not.toBeInTheDocument();
  });

  // The SQL stores no Power Score for a season without a match won or lost.
  it('shows a season of only ties as ties only: no 0-0 and no Power Score', () => {
    renderCards({
      seasons: [
        season({ matchWins: 0, matchLosses: 0, gameWins: 3, gameLosses: 3, powerScore: null }),
      ],
    });

    expect(screen.getByText('Last season · Fall 2026')).toBeInTheDocument();
    expect(screen.getByText('Ties only — no wins or losses')).toBeInTheDocument();
    expect(screen.queryByText('0-0')).not.toBeInTheDocument();
    expect(screen.queryByText(/Power Score/)).not.toBeInTheDocument();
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

  it('keeps the current cards when the read has not answered yet', () => {
    renderCards({ seasons: undefined });

    expect(screen.getByText('Current cards')).toBeInTheDocument();
    expect(screen.queryByText(/First season/)).not.toBeInTheDocument();
  });

  // Offline, the read is paused: no data, no error and not loading. A team with
  // past seasons must not read as a first-season team on a phone with no signal.
  it('says first season only after a read paused offline comes back empty', async () => {
    vi.mocked(fetchTeamSeasonResults).mockResolvedValue([]);
    onlineManager.setOnline(false);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <TeamPageCards />
      </QueryClientProvider>
    );

    expect(queryClient.getQueryState(['team-season-results', 't-1'])?.fetchStatus).toBe('paused');
    expect(screen.getByText('Current cards')).toBeInTheDocument();
    expect(screen.queryByText(/First season/)).not.toBeInTheDocument();
    expect(fetchTeamSeasonResults).not.toHaveBeenCalled();

    act(() => {
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText('First season — no results yet')).toBeInTheDocument();
    expect(screen.queryByText('Current cards')).not.toBeInTheDocument();
    expect(fetchTeamSeasonResults).toHaveBeenCalledWith('t-1');
  });

  it('holds the space while it loads', () => {
    const { container } = renderCards({ isLoading: true });

    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText(/First season/)).not.toBeInTheDocument();
  });
});
