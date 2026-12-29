import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { LinkedNight } from '../LinkedNight';

const book = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/history/useRecordBookSource', () => ({ useRecordBookSource: book }));

it('keeps the league date, both winners and ties, never another season or a hidden opponent', () => {
  const row = {
    seasonId: 'season',
    team1Id: 'a',
    team2Id: 'b',
    winnerId: 'b',
    games: [1, 2],
    date: '2026-10-16T00:30:00Z',
    id: 'one',
  };
  book.mockReturnValue({
    data: {
      teams: ['a', 'b', 'c'].map((id) => ({ id, name: 'Team ' + id })),
      seasonStats: ['a', 'b', 'c'].map((teamId) => ({
        seasonId: 'season',
        teamId,
        divisionName: teamId === 'c' ? 'Hidden' : 'Rec',
      })),
      regularMatches: [
        row,
        { ...row, id: 'tie', winnerId: null, games: [1, 1] },
        { ...row, id: 'hidden', team2Id: 'c', winnerId: 'c' },
        { ...row, id: 'yesterday', date: '2026-10-15T00:30:00Z' },
        { ...row, id: 'wrong-season', seasonId: 'other' },
      ],
    },
  });
  render(
    <MemoryRouter>
      <LinkedNight date="2026-10-15" seasonId="season" />
    </MemoryRouter>
  );
  expect(screen.getByRole('heading')).toHaveTextContent(/October 15/);
  const links = screen.getAllByRole('link');
  expect(links).toHaveLength(2);
  expect(links[0]).toHaveTextContent('Team a1–2Team b');
  expect(links[0]).toHaveAttribute('href', '/compare?team1=a&team2=b&matches=all');
  expect(links[1]).toHaveTextContent('1–1');
  expect(screen.queryByText('Team c')).toBeNull();
});
