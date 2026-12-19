import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import HistoryPageContent from '../HistoryPageContent';

const mockUseHistoricalSeasons = vi.fn();
vi.mock('@/hooks/useSeasons', () => ({
  useHistoricalSeasons: () => mockUseHistoricalSeasons(),
}));
vi.mock('../SeasonAccordion', () => ({ default: () => <div>Seasons</div> }));

describe('HistoryPageContent when the seasons fail to load', () => {
  it('gives a safe reason and a way to try again', () => {
    const refetch = vi.fn();
    mockUseHistoricalSeasons.mockReturnValue({
      // A first load that failed has no data at all.
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('permission denied for table seasons'),
      refetch,
    });

    render(
      <MemoryRouter>
        <HistoryPageContent />
      </MemoryRouter>
    );

    expect(screen.getByText('Failed to load season history')).toBeInTheDocument();
    expect(screen.queryByText(/permission denied/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
  // A refresh that fails later (returning to the tab after ten minutes) keeps
  // the seasons it had. The list must not turn into the error card.
  it('keeps the seasons on screen when a later refresh fails', () => {
    mockUseHistoricalSeasons.mockReturnValue({
      data: [{ id: 's1' }, { id: 's2' }],
      isLoading: false,
      isError: true,
      error: new Error('Failed to fetch'),
      refetch: vi.fn(),
    });

    render(
      <MemoryRouter>
        <HistoryPageContent />
      </MemoryRouter>
    );

    expect(screen.getAllByText('Seasons')).toHaveLength(2);
    expect(screen.queryByText('Failed to load season history')).not.toBeInTheDocument();
  });
  it('lists one accordion per season when they load', () => {
    mockUseHistoricalSeasons.mockReturnValue({
      data: [{ id: 's1' }, { id: 's2' }],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(
      <MemoryRouter>
        <HistoryPageContent />
      </MemoryRouter>
    );

    expect(screen.getAllByText('Seasons')).toHaveLength(2);
  });
  it('invites the visitor to look at the current season when there is no history yet', () => {
    mockUseHistoricalSeasons.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    render(
      <MemoryRouter>
        <HistoryPageContent />
      </MemoryRouter>
    );

    expect(screen.getByText('No season history yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view current season/i })).toBeInTheDocument();
  });
});
