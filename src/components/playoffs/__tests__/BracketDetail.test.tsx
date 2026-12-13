import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { BracketState } from '@/constants/brackets';
import type { PlayoffBracket } from '@/types/playoffTypes';

import BracketDetail from '../BracketDetail';

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));
vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false }),
}));
vi.mock('@/hooks/brackets/useBracketParticipants', () => ({
  useBracketParticipants: () => ({ data: [] }),
}));
vi.mock('@/components/playoffs/BracketView', () => ({
  default: () => <div data-testid="bracket-view" />,
}));
vi.mock('@/components/playoffs/ChampionDisplay', () => ({
  default: () => <div data-testid="champion-display" />,
}));
vi.mock('../SeedingUpdateDialog', () => ({ SeedingUpdateDialog: () => null }));
vi.mock('../admin/RearrangeBracketDialog', () => ({ default: () => null }));
vi.mock('../admin/EditBracketDialog', () => ({ default: () => null }));
vi.mock('../admin/BracketAdminToolbar', () => ({ default: () => null }));

const bracket = (state: BracketState): PlayoffBracket =>
  ({
    id: 'b1',
    name: 'Competitive Playoffs',
    division: 'Competitive',
    format: 'Double Elimination',
    state,
    champion: null,
    matches: [],
  }) as unknown as PlayoffBracket;

const renderDetail = (state: BracketState) =>
  render(
    <BracketDetail bracketId="b1" bracket={bracket(state)} teams={[]} bracketLoading={false} />
  );

describe('BracketDetail status tag', () => {
  it('reads "Live" on a bracket that is being played, not "In_progress"', () => {
    renderDetail('in_progress');

    expect(screen.getByText('Live')).toHaveClass('paper-tag');
    expect(screen.queryByText(/In_progress/i)).not.toBeInTheDocument();
  });

  it('reads "Pending" before the first match', () => {
    renderDetail('pending');

    expect(screen.getByText('Pending')).toHaveClass('paper-tag');
  });

  it('reads "Completed" on a finished bracket', () => {
    renderDetail('completed');

    expect(screen.getByText('Completed')).toHaveClass('paper-tag');
  });
});

describe('BracketDetail before the bracket loads', () => {
  // The spinner was raw blue on the paper page; it is the label grey now.
  it('shows a grey spinner', () => {
    const { container } = render(
      <BracketDetail bracketId="b1" bracket={null} teams={[]} bracketLoading />
    );

    const spinner = container.querySelector('.animate-spin');
    expect(spinner).toHaveClass('text-muted-foreground');
    expect(spinner).not.toHaveClass('text-blue-500');
  });
});
