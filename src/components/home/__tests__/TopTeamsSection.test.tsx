import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';

const mocks = vi.hoisted(() => ({
  teams: [] as Team[],
}));

vi.mock('@/hooks/useTeams', () => ({
  useTeams: () => ({
    teams: mocks.teams,
    isLoading: false,
    error: null,
    fetchTeams: vi.fn(),
  }),
}));
vi.mock('@/components/transitions/PageTransition', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
// The card itself is covered by TopTeams.test.tsx. The stub shows which teams
// it was handed, in order.
vi.mock('@/components/home/TopTeams', () => ({
  default: ({ teams }: { teams: Team[] }) => (
    <ol data-testid="top-teams">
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
  });

  // Preseason: the card gets no teams, so it shows its "No Teams Ranked Yet" state.
  it('hands the card no teams before anyone has played', async () => {
    mocks.teams = [team('a'), team('b'), team('c')];

    render(<TopTeamsSection />);

    expect(await shownTeams()).toEqual([]);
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
