import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FinalStandings } from '../FinalStandings';

const mocks = vi.hoisted(() => ({
  fetchFinalStandings: vi.fn(),
}));

let isWinterTheme = false;
vi.mock('@/hooks/useSeasonalTheme', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSeasonalTheme')>()),
  useSeasonalThemeBase: () => ({ isWinterTheme }),
  useSeasonalTheme: () => ({ isWinterTheme }),
}));

vi.mock('@/services/brackets/BracketReadService', () => ({
  fetchFinalStandings: mocks.fetchFinalStandings,
}));

const standings = [
  {
    placement: 1,
    wins: 3,
    losses: 0,
    game_wins: 6,
    game_losses: 1,
    teams: { id: 'team-1', name: 'Alpha Cornholers', logo_url: null, image_url: null },
  },
];

const renderStandings = (bracketId: string, show?: boolean) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <FinalStandings bracketId={bracketId} show={show} />
      </QueryClientProvider>
    </MemoryRouter>
  );
};

describe('FinalStandings', () => {
  beforeEach(() => {
    isWinterTheme = false;
    mocks.fetchFinalStandings.mockResolvedValue(standings);
  });

  it('asks once for the standings of the bracket and shows them', async () => {
    renderStandings('bracket-1', true);

    expect(await screen.findByText('Alpha Cornholers')).toBeInTheDocument();
    expect(mocks.fetchFinalStandings).toHaveBeenCalledTimes(1);
    expect(mocks.fetchFinalStandings).toHaveBeenCalledWith('bracket-1');
  });

  it('shows the standings by default when show is not given', async () => {
    renderStandings('bracket-1');

    expect(await screen.findByText('Alpha Cornholers')).toBeInTheDocument();
    expect(mocks.fetchFinalStandings).toHaveBeenCalledWith('bracket-1');
  });

  it('shows nothing and asks for nothing when show is false', async () => {
    const { container } = renderStandings('bracket-1', false);

    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(mocks.fetchFinalStandings).not.toHaveBeenCalled();
  });

  it('asks for nothing while there is no bracket id', async () => {
    const { container } = renderStandings('', true);

    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(mocks.fetchFinalStandings).not.toHaveBeenCalled();
  });

  describe('the place marks', () => {
    const team = (n: number) => ({
      placement: n,
      wins: 1,
      losses: 1,
      game_wins: 2,
      game_losses: 2,
      teams: { id: `team-${n}`, name: `Team ${n}`, logo_url: null, image_url: null },
    });

    beforeEach(() => {
      mocks.fetchFinalStandings.mockResolvedValue([1, 2, 3, 4].map(team));
    });

    it('prints a seal for each of the top three places on paper', async () => {
      const { container } = renderStandings('bracket-1', true);

      expect(await screen.findByText('Team 4')).toBeInTheDocument();
      expect(screen.getByText('Champion')).toHaveClass('sr-only');
      expect(screen.getByText('Runner-up')).toBeInTheDocument();
      expect(screen.getByText('Third place')).toBeInTheDocument();
      expect(container.querySelectorAll('[data-paper-badge="seal"]')).toHaveLength(3);
    });

    it('keeps the trophy icons in winter', async () => {
      isWinterTheme = true;
      const { container } = renderStandings('bracket-1', true);

      expect(await screen.findByText('Team 4')).toBeInTheDocument();
      expect(container.querySelector('[data-paper-badge="seal"]')).toBeNull();
      expect(screen.queryByText('Champion')).not.toBeInTheDocument();
      // The heading trophy plus one icon for each of the three places.
      expect(container.querySelectorAll('svg')).toHaveLength(4);
    });
  });
});
