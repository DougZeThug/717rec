import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { PlayoffBracket } from '@/types/playoffTypes';

// The real list and archive; only their reads are stubbed.
vi.mock('@/hooks/useSeasons', () => ({
  useSeasons: () => ({
    data: [{ id: 's-fall', name: 'Fall 2026', start_date: '2026-09-01' }],
    isLoading: false,
  }),
}));
vi.mock('@/hooks/playoffs/useChampionFlags', () => ({
  useChampionFlags: () => ({ data: [] }),
}));
vi.mock('@/hooks/useDivisions', () => ({
  useDivisions: () => ({ divisions: [{ name: 'Competitive', display_division: 'Competitive' }] }),
}));
vi.mock('@/hooks/playoffs/useProjectedSeeds', () => ({
  useProjectedSeeds: () => ({ seedsByDivision: {}, finalWeek: null, isReady: false }),
}));
vi.mock('@/components/playoffs/BracketDetail', () => ({
  default: () => <div data-testid="bracket-detail">Bracket detail</div>,
}));
vi.mock('@/utils/logger', () => ({ bracketLog: vi.fn() }));

import type { PlayoffPageData } from '../../hooks/usePlayoffPageData';
import PlayoffView from '../PlayoffView';

const FALL_BRACKET: PlayoffBracket = {
  id: 'b-1',
  name: 'Competitive Fall 2026',
  division: 'Competitive',
  seasonId: 's-fall',
  state: 'completed',
  format: 'Double Elimination',
  uses_brackets_manager: true,
};

const makeData = (overrides: Partial<PlayoffPageData> = {}): PlayoffPageData =>
  ({
    isAdmin: false,
    selectedBracketId: null,
    setSelectedBracketId: vi.fn(),
    closeBracket: vi.fn(),
    ready: false,
    error: null,
    divisionsError: null,
    bracketsError: null,
    selectedBracketError: null,
    retrySelectedBracket: vi.fn(),
    divisions: [],
    availableDivisions: ['Competitive'],
    typesafeBracketsByDivision: { Competitive: [FALL_BRACKET] },
    allBrackets: [FALL_BRACKET],
    inPlaySeasonIds: [],
    bracket: null,
    teams: [],
    isLoading: false,
    selectedSeasonId: null,
    ...overrides,
  }) as unknown as PlayoffPageData;

const renderView = (data: PlayoffPageData) =>
  render(
    <MemoryRouter>
      <PlayoffView
        bracketDialogOpen={false}
        setBracketDialogOpen={vi.fn()}
        onCreateBracket={vi.fn()}
        onDeleteBracket={vi.fn()}
        data={data}
      />
    </MemoryRouter>
  );

describe('PlayoffView with no season chosen', () => {
  it('lists every season by season, and a row opens its bracket from the list', async () => {
    const data = makeData();
    renderView(data);

    expect(screen.getByRole('heading', { name: 'Fall 2026' })).toBeInTheDocument();
    expect(screen.queryByText('Competitive Division')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Competitive Final/ }));

    // The page's own open path: it marks the step as opened from the list
    // (so Back returns here) and starts the bracket read early.
    expect(data.setSelectedBracketId).toHaveBeenCalledWith('b-1');
  });

  it('keeps the division cards, with the same rows, when a season is chosen', () => {
    renderView(makeData({ selectedSeasonId: 's-fall' }));

    expect(screen.getByText('Competitive Division')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Fall 2026' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Competitive Fall 2026 Final/ })).toHaveClass(
      'min-h-11'
    );
  });
});
