import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';

const mocks = vi.hoisted(() => ({
  teams: [] as Team[],
  error: null as Error | null,
  failedToLoad: false,
}));

vi.mock('@/hooks/useTeams', () => ({
  useTeams: () => ({
    teams: mocks.teams,
    isLoading: false,
    error: mocks.error,
    failedToLoad: mocks.failedToLoad,
    fetchTeams: vi.fn(),
  }),
}));
// The card itself is covered by TopTeams.test.tsx. The stub shows which teams
// it was handed, in order.
vi.mock('@/components/home/TopTeams', () => ({
  default: ({ teams, error }: { teams: Team[]; error?: Error | null }) => (
    <ol data-testid="top-teams" data-error={error ? 'yes' : 'no'}>
      {teams.map((team) => (
        <li key={team.id}>{team.name}</li>
      ))}
    </ol>
  ),
}));

import { TopTeamsSection } from '../IndexSections';

const team = (id: string, overrides: Partial<Team> = {}): Team => ({
  id,
  name: `Team ${id}`,
  wins: 0,
  losses: 0,
  game_wins: 0,
  game_losses: 0,
  power_score: null,
  ...overrides,
});

const shownTeams = async () =>
  Array.from(
    (await screen.findByTestId('top-teams')).querySelectorAll('li'),
    (li) => li.textContent
  );

describe('TopTeamsSection', () => {
  beforeEach(() => {
    mocks.teams = [];
    mocks.error = null;
    mocks.failedToLoad = false;
  });

  // Preseason or off-season: no team has played, so the block is left out.
  it('draws nothing before anyone has played', () => {
    mocks.teams = [team('a'), team('b'), team('c')];

    const { container } = render(<TopTeamsSection />);

    expect(container).toBeEmptyDOMElement();
  });

  it('draws nothing when there are no teams at all', () => {
    const { container } = render(<TopTeamsSection />);

    expect(container).toBeEmptyDOMElement();
  });

  // A failed load must still reach the card, which shows Try Again.
  it('still hands the card a load error when the list never loaded', async () => {
    mocks.error = new Error('boom');
    mocks.failedToLoad = true;

    render(<TopTeamsSection />);

    expect(await screen.findByTestId('top-teams')).toHaveAttribute('data-error', 'yes');
  });

  // The teams poll on league night. One dropped poll keeps the list it has,
  // in the same order, with no message.
  it('keeps the teams, in Power Score order, with no error when a refresh fails', async () => {
    mocks.error = new Error('Failed to fetch');
    mocks.teams = [
      team('a', { wins: 1, game_wins: 2, game_losses: 1, power_score: 55 }),
      team('b', { wins: 2, game_wins: 4, game_losses: 1, power_score: 81.2 }),
      team('c', { wins: 1, game_wins: 2, game_losses: 2, power_score: 60 }),
    ];

    render(<TopTeamsSection />);

    expect(await shownTeams()).toEqual(['Team b', 'Team c', 'Team a']);
    expect(screen.getByTestId('top-teams')).toHaveAttribute('data-error', 'no');
  });

  // The list loaded empty (off-season), then a refresh failed. That is not
  // "couldn't load": the Home outage notice does not count it either.
  it('draws nothing when a refresh fails after an empty list loaded', () => {
    mocks.error = new Error('Failed to fetch');

    const { container } = render(<TopTeamsSection />);

    expect(container).toBeEmptyDOMElement();
  });

  it('lists every team, zeros included, once one team has played', async () => {
    mocks.teams = [
      team('a'),
      team('b', { wins: 1, game_wins: 2, game_losses: 1, power_score: 72.4 }),
      team('c'),
    ];

    render(<TopTeamsSection />);

    expect(await shownTeams()).toEqual(['Team b', 'Team a', 'Team c']);
  });

  // A tie leaves W-L at 0-0, but the team played and has a Power Score.
  it('counts a tie as a game played', async () => {
    mocks.teams = [team('a'), team('b', { game_wins: 1, game_losses: 1, power_score: 40 })];

    render(<TopTeamsSection />);

    expect(await shownTeams()).toEqual(['Team b', 'Team a']);
  });
});
