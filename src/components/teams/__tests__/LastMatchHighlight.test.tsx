import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import type { Match } from '@/types';

import LastMatchHighlight from '../LastMatchHighlight';

const match = (winnerId: string | undefined, overrides: Partial<Match> = {}): Match =>
  ({
    id: 'm1',
    team1Id: 'team-1',
    team2Id: 'team-2',
    // The stored match result (1/0), not the game counts. Never printed.
    team1Score: winnerId === 'team-1' ? 1 : 0,
    team2Score: winnerId === 'team-2' ? 1 : 0,
    team1_game_wins: winnerId === 'team-1' ? 2 : 1,
    team2_game_wins: winnerId === 'team-1' ? 1 : 2,
    iscompleted: true,
    winnerId,
    team2Details: { name: 'Off Dogs' },
    ...overrides,
  }) as unknown as Match;

const renderIt = (pastMatches: Match[]) =>
  render(
    <MemoryRouter>
      <LastMatchHighlight teamId="team-1" pastMatches={pastMatches} />
    </MemoryRouter>
  );

describe('LastMatchHighlight', () => {
  it('shows a W with the paper win-square hook after a win', () => {
    renderIt([match('team-1')]);
    expect(screen.getByText('W')).toHaveClass('paper-wl', 'paper-wl-win');
    expect(screen.getByRole('link', { name: /Off Dogs/ })).toBeInTheDocument();
  });

  it('shows an L as an outlined square after a loss', () => {
    renderIt([match('team-2')]);
    const lossMark = screen.getByText('L');
    expect(lossMark).toHaveClass('paper-wl');
    expect(lossMark).not.toHaveClass('paper-wl-win');
  });

  it('prints the game wins, not the stored 1–0 result', () => {
    renderIt([match('team-1')]);
    expect(screen.getByText('2–1')).toBeInTheDocument();
    expect(screen.getByText('Win, 2 to 1')).toHaveClass('sr-only');
    expect(screen.queryByText('1-0')).not.toBeInTheDocument();
  });

  // A completed match with no winner is a tie, not a loss.
  it('shows a T, not an L, after a tie', () => {
    renderIt([match(undefined, { team1_game_wins: 1, team2_game_wins: 1 })]);
    const tieMark = screen.getByText('T');
    expect(tieMark).not.toHaveClass('paper-wl-win');
    expect(tieMark).not.toHaveClass('text-red-600');
    expect(screen.queryByText('L')).not.toBeInTheDocument();
    expect(screen.getByText('1–1')).toBeInTheDocument();
    expect(screen.getByText('Tie, 1 to 1')).toHaveClass('sr-only');
  });

  it('prints FINAL when the game counts were not recorded', () => {
    renderIt([match('team-1', { team1_game_wins: undefined, team2_game_wins: undefined })]);
    expect(screen.getByText('W')).toBeInTheDocument();
    expect(screen.getByText('FINAL')).toBeInTheDocument();
    expect(screen.getByText('Win, final, game score not recorded')).toHaveClass('sr-only');
  });

  it('shows nothing when the last match is not final yet', () => {
    const { container } = renderIt([
      match(undefined, { iscompleted: false, team1_game_wins: 0, team2_game_wins: 0 }),
    ]);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing with no past matches', () => {
    const { container } = renderIt([]);
    expect(container).toBeEmptyDOMElement();
  });
});
