import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PlayoffRunCard from '../PlayoffRunCard';

const entry = vi.hoisted(() => vi.fn());
const bracket = vi.hoisted(() => vi.fn());
const standings = vi.hoisted(() => vi.fn());

vi.mock('@/services/brackets/BracketReadService', () => ({
  fetchTeamBracket: entry,
  fetchFinalStandings: standings,
}));
vi.mock('@/hooks/brackets/useBracketData', () => ({
  useBracketData: () => ({ data: bracket(), isLoadingError: false, refetch: vi.fn() }),
}));

const ME = 'team-1';
const match = (over: Record<string, unknown>) => ({
  round: 1,
  matchType: 'winners',
  team1Id: ME,
  team2Id: null,
  winnerId: null,
  ...over,
});
const drawn = (matches: unknown[], over: Record<string, unknown> = {}) => ({
  title: 'Rec Fall2026',
  format: 'Double Elimination',
  state: 'in_progress',
  matches: [...matches, match({ team1Id: 'x', round: 4 })],
  ...over,
});

const renderCard = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PlayoffRunCard team={{ id: ME, name: 'Rail Riders', logoUrl: null }} seasonId="season-9" />
      </MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => {
  entry.mockResolvedValue({ hasBrackets: true, bracketId: 'bracket-1' });
  standings.mockResolvedValue([]);
  bracket.mockReturnValue(drawn([]));
});

describe('PlayoffRunCard', () => {
  it('names the next opponent, and prints no time or board', async () => {
    bracket.mockReturnValue(
      drawn([match({ team2Id: 'team-2', team2Name: 'Burning Holes & Taking Souls' })])
    );
    renderCard();

    expect(await screen.findByText('Burning Holes & Taking Souls')).toBeInTheDocument();
    expect(screen.getByText(/Winners Round 1/)).toBeInTheDocument();
    expect(screen.getByText('Rec Fall 2026')).toBeInTheDocument();
    expect(screen.queryByText(/PM|Court|Board/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See your bracket' })).toHaveAttribute(
      'href',
      '/playoffs?season=season-9&bracket=bracket-1'
    );
  });

  it('says a bye with an open slot', async () => {
    bracket.mockReturnValue(drawn([match({ winnerId: ME }), match({ round: 2 })]));
    renderCard();
    expect(
      await screen.findByText(/You have a bye. Your next opponent is not decided yet./)
    ).toBeInTheDocument();
  });

  it('gives the stored place once the bracket is over', async () => {
    standings.mockResolvedValue([{ placement: 5, teams: { id: ME } }]);
    bracket.mockReturnValue(
      drawn([match({ matchType: 'losers', team2Id: 'team-2', winnerId: 'team-2' })], {
        state: 'completed',
      })
    );
    renderCard();
    expect(
      await screen.findByText('Your playoff run is over. You finished 5th.')
    ).toBeInTheDocument();
  });

  it('names no place while the bracket is still being played', async () => {
    bracket.mockReturnValue(
      drawn([match({ matchType: 'losers', team2Id: 'team-2', winnerId: 'team-2' })])
    );
    renderCard();
    expect(await screen.findByText('Your playoff run is over.')).toBeInTheDocument();
    expect(standings).not.toHaveBeenCalled();
  });

  it.each([
    [{ hasBrackets: false, bracketId: null }, 'The bracket is not posted yet.'],
    [{ hasBrackets: true, bracketId: null }, 'Your team is not in a posted bracket.'],
  ])('is honest with no bracket for the team: %j', async (answer, text) => {
    entry.mockResolvedValue(answer);
    renderCard();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the playoffs' })).toHaveAttribute(
      'href',
      '/playoffs'
    );
  });

  it('says a failed read and tries again', async () => {
    entry.mockRejectedValueOnce(new Error('down'));
    renderCard();
    await userEvent.click(await screen.findByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('link', { name: 'See your bracket' })).toBeInTheDocument();
  });
});
