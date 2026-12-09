import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import type { Match } from '@/types';

import LastMatchHighlight from '../LastMatchHighlight';

const match = (winnerId: string): Match =>
  ({
    id: 'm1',
    team1Id: 'team-1',
    team2Id: 'team-2',
    team1Score: 2,
    team2Score: 1,
    winnerId,
    team2Details: { name: 'Off Dogs' },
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

  it('shows nothing with no past matches', () => {
    const { container } = renderIt([]);
    expect(container).toBeEmptyDOMElement();
  });
});
