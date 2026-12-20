import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlayoffPageData } from '../../hooks/usePlayoffPageData';
import PlayoffPageLayout from '../PlayoffPageLayout';

const mocks = vi.hoisted(() => ({
  realtime: vi.fn(),
  challongeConfig: vi.fn(),
  viewSelection: vi.fn(),
}));

vi.mock('@/hooks/brackets/useBracketsManagerRealtime', () => ({
  useBracketsManagerRealtime: mocks.realtime,
}));
vi.mock('@/hooks/useChallongeFallback', () => ({
  useChallongeFallbackConfig: mocks.challongeConfig,
}));
vi.mock('../../hooks/useViewSelection', () => ({ useViewSelection: mocks.viewSelection }));
vi.mock('../../hooks/usePlayoffViewState', () => ({
  usePlayoffViewState: () => ({
    bracketDialogOpen: false,
    setBracketDialogOpen: vi.fn(),
    handleCreateBracket: vi.fn(),
    handleDeleteBracket: vi.fn(),
    teamDialogOpen: false,
    setTeamDialogOpen: vi.fn(),
    deletingBracket: null,
    setDeletingBracket: vi.fn(),
    handleConfirmDeleteBracket: vi.fn(),
    isDeleting: false,
  }),
}));
vi.mock('../PlayoffViewSelector', () => ({
  PlayoffViewSelector: ({
    view,
    data,
    liveUpdates,
  }: {
    view: string;
    data: { marker: string };
    liveUpdates?: boolean;
  }) => (
    <div data-testid="view-selector" data-live-updates={liveUpdates ? 'true' : 'false'}>
      {`${view}:${data.marker}`}
    </div>
  ),
}));
vi.mock('@/components/playoffs/dialogs/PlayoffDialogs', () => ({
  default: () => <div data-testid="dialogs" />,
}));
vi.mock('@/components/playoffs/embeds/ChallongeFallback', () => ({
  ChallongeFallback: () => <div data-testid="challonge-fallback" />,
}));
vi.mock('@/components/playoffs/PlayoffHeader', () => ({
  default: () => <div data-testid="header" />,
}));
vi.mock('@/components/playoffs/SeasonSelector', () => ({
  default: () => <div data-testid="season-selector" />,
}));

const makeData = (overrides: Record<string, unknown> = {}) =>
  ({
    marker: 'page-data',
    isLoading: false,
    selectedBracketId: null,
    bracket: null,
    selectedSeasonId: 's1',
    setSelectedSeasonId: vi.fn(),
    ...overrides,
  }) as unknown as PlayoffPageData;

const renderLayout = (data: PlayoffPageData) => render(<PlayoffPageLayout data={data} />);

describe('PlayoffPageLayout', () => {
  beforeEach(() => {
    mocks.realtime.mockReturnValue({ realtimeEnabled: false });
    mocks.challongeConfig.mockReturnValue({ data: { enabled: true } });
    mocks.viewSelection.mockReturnValue('public');
  });

  it('gives the view selector the selected view and the page data', () => {
    mocks.viewSelection.mockReturnValue('admin');

    renderLayout(makeData());

    expect(screen.getByTestId('view-selector')).toHaveTextContent('admin:page-data');
    expect(screen.getByTestId('dialogs')).toBeInTheDocument();
  });

  describe('realtime subscription', () => {
    it('passes the selected bracket id and the bracket stage id', () => {
      renderLayout(makeData({ selectedBracketId: 'b1', bracket: { stageId: 42 } }));

      expect(mocks.realtime).toHaveBeenCalledWith('b1', 42);
    });

    it('passes null for the stage when no bracket is loaded', () => {
      renderLayout(makeData({ selectedBracketId: 'b1', bracket: null }));

      expect(mocks.realtime).toHaveBeenCalledWith('b1', null);
    });
  });

  // The status line above the bracket says "updates as scores come in" only
  // when this is true. No floating pill is drawn over the bracket any more.
  describe('live updates on the status line', () => {
    beforeEach(() => {
      mocks.realtime.mockReturnValue({ realtimeEnabled: true });
    });

    const liveUpdates = () => screen.getByTestId('view-selector').dataset.liveUpdates;

    it('are on for a bracket that is still being played', () => {
      renderLayout(
        makeData({ selectedBracketId: 'b1', bracket: { stageId: 42, state: 'in_progress' } })
      );

      expect(liveUpdates()).toBe('true');
    });

    it('are off on a finished bracket: nothing is left to update', () => {
      renderLayout(
        makeData({ selectedBracketId: 'b1', bracket: { stageId: 42, state: 'completed' } })
      );

      expect(mocks.realtime).toHaveBeenCalledWith('b1', 42);
      expect(liveUpdates()).toBe('false');
    });

    it('are off when no bracket is selected', () => {
      renderLayout(makeData());

      expect(liveUpdates()).toBe('false');
    });

    it('are off when the realtime channel is not connected', () => {
      mocks.realtime.mockReturnValue({ realtimeEnabled: false });

      renderLayout(
        makeData({ selectedBracketId: 'b1', bracket: { stageId: 42, state: 'in_progress' } })
      );

      expect(liveUpdates()).toBe('false');
    });

    it('draws no floating status over the page', () => {
      renderLayout(
        makeData({ selectedBracketId: 'b1', bracket: { stageId: 42, state: 'in_progress' } })
      );

      expect(screen.queryByText(/Live updates enabled/)).not.toBeInTheDocument();
      expect(document.querySelector('.fixed')).toBeNull();
    });
  });

  describe('Challonge fallback', () => {
    it('shows when the page is loaded, no bracket is selected and the fallback is enabled', () => {
      renderLayout(makeData());

      expect(screen.getByTestId('challonge-fallback')).toBeInTheDocument();
    });

    it('stays hidden while the page loads', () => {
      renderLayout(makeData({ isLoading: true }));

      expect(screen.queryByTestId('challonge-fallback')).not.toBeInTheDocument();
    });

    it('stays hidden when a bracket is selected', () => {
      renderLayout(makeData({ selectedBracketId: 'b1' }));

      expect(screen.queryByTestId('challonge-fallback')).not.toBeInTheDocument();
    });

    it('stays hidden when the fallback is turned off', () => {
      mocks.challongeConfig.mockReturnValue({ data: { enabled: false } });

      renderLayout(makeData());

      expect(screen.queryByTestId('challonge-fallback')).not.toBeInTheDocument();
    });

    it('stays hidden while the fallback setting has not loaded', () => {
      mocks.challongeConfig.mockReturnValue({ data: undefined });

      renderLayout(makeData());

      expect(screen.queryByTestId('challonge-fallback')).not.toBeInTheDocument();
    });
  });

  describe('page ground', () => {
    it('prints the page on quiet paper', () => {
      const { container } = renderLayout(makeData());

      expect(container.firstChild).toHaveClass('paper-ground');
    });
  });
});
