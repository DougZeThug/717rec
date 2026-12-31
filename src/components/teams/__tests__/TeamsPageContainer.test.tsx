import { fireEvent, render as renderPlain, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockIsMobile, mockUsePrefs, setters, mockTeams, mockLastSeason } = vi.hoisted(() => ({
  mockIsMobile: vi.fn(),
  mockUsePrefs: vi.fn(),
  setters: { setDisplayMode: vi.fn(), setViewMode: vi.fn(), setSortMode: vi.fn() },
  mockTeams: vi.fn(),
  mockLastSeason: vi.fn(),
}));

vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockIsMobile() }));
vi.mock('@/hooks/teams', () => ({ useTeamsArray: () => mockTeams() }));
vi.mock('@/hooks/teams/useTeamSeasonResults', () => ({
  useLastSeasonByTeam: (enabled: boolean) => mockLastSeason(enabled),
  useLastSeasonCorrections: () => new Map(),
}));
vi.mock('@/hooks/useScrollRestoration', () => ({ default: vi.fn() }));
vi.mock('@/hooks/useTeamsPreferences', () => ({
  useTeamsPreferences: (options: unknown) => mockUsePrefs(options),
}));
vi.mock('../TeamsHeader', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../TeamsContainer', () => ({
  default: (props: {
    displayMode: string;
    viewMode: string;
    sortMode: string;
    search: { text: string };
  }) => (
    <>
      <p>{`teams ${props.displayMode} ${props.viewMode} ${props.sortMode}`}</p>
      <p data-testid="search">{props.search.text}</p>
    </>
  ),
}));

import TeamsPageContainer from '../TeamsPageContainer';

const render = (ui: React.ReactElement, address = '/teams') =>
  renderPlain(<MemoryRouter initialEntries={[address]}>{ui}</MemoryRouter>);
const findField = () => screen.queryByRole('searchbox', { name: 'Find a team' });

describe('TeamsPageContainer', () => {
  beforeAll(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsMobile.mockReturnValue(false);
    mockUsePrefs.mockReturnValue({
      displayMode: 'all',
      viewMode: 'grid',
      sortMode: 'rank',
      ...setters,
    });
    // In season: every team has a result, so no last-season read.
    mockTeams.mockReturnValue({ teams: [{ id: 't1', name: 'Aces', wins: 3, losses: 1 }] });
    mockLastSeason.mockReturnValue({
      data: undefined,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  it('reads last seasons only when a listed team has no result this season', () => {
    render(<TeamsPageContainer />);
    expect(mockLastSeason).toHaveBeenLastCalledWith(false);

    mockTeams.mockReturnValue({
      teams: [
        { id: 't1', name: 'Aces', wins: 3, losses: 1 },
        { id: 't2', name: 'Bandits', wins: 0, losses: 0, power_score: null },
      ],
    });
    render(<TeamsPageContainer />);
    expect(mockLastSeason).toHaveBeenLastCalledWith(true);
  });

  it('offers one Try again for the page when the last-season read fails', async () => {
    const refetch = vi.fn();
    mockTeams.mockReturnValue({ teams: [{ id: 't1', name: 'Aces', wins: 0, losses: 0 }] });
    mockLastSeason.mockReturnValue({
      data: undefined,
      isError: true,
      error: new Error('boom'),
      refetch,
    });
    render(<TeamsPageContainer />);

    expect(screen.getByText('Last-season records could not load')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('starts on All Teams for a wide screen', () => {
    render(<TeamsPageContainer />);

    expect(mockUsePrefs).toHaveBeenCalledWith(
      expect.objectContaining({ defaultDisplayMode: 'all', defaultSortMode: 'rank' })
    );
    expect(screen.getByText('teams all grid rank')).toBeInTheDocument();
  });

  it('starts grouped by division on a phone', () => {
    mockIsMobile.mockReturnValue(true);
    render(<TeamsPageContainer />);

    expect(mockUsePrefs).toHaveBeenCalledWith(
      expect.objectContaining({ defaultDisplayMode: 'grouped' })
    );
  });

  it('has Find a team on a phone only: a wide screen has Search in the header', async () => {
    const { unmount } = render(<TeamsPageContainer />);
    expect(findField()).not.toBeInTheDocument();
    unmount();

    mockIsMobile.mockReturnValue(true);
    render(<TeamsPageContainer />);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find a team' }), ' wrong ');
    expect(findField()).toHaveValue(' wrong ');
    expect(screen.getByTestId('search').textContent).toBe('wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(findField()).toHaveValue('');
    expect(findField()).toHaveFocus();
  });

  it('shows the field on a wide screen for a link with a query, and keeps it', () => {
    render(<TeamsPageContainer />, '/teams?q=hole');
    expect(findField()).toHaveValue('hole');
    expect(screen.getByTestId('search')).toHaveTextContent('hole');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    expect(findField()).toHaveValue('');
  });

  it('lets the desktop toggles change the view and the grouping', () => {
    render(<TeamsPageContainer />);

    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(setters.setViewMode).toHaveBeenCalledWith('list');

    fireEvent.click(screen.getByRole('button', { name: 'By Division' }));
    expect(setters.setDisplayMode).toHaveBeenCalledWith('grouped');
  });

  it.each([
    ['Sort', /Sort:\s*Power Score/, 'A-Z', 'setSortMode', 'alpha', 'Power Score', 'rank'],
    ['View', /View:\s*All/, 'By Division', 'setDisplayMode', 'grouped', 'All Teams', 'all'],
    ['Style', /Style:\s*Grid/, 'List', 'setViewMode', 'list', 'Grid', 'grid'],
  ] as const)(
    'lets the phone %s menu pick either option',
    async (_label, trigger, otherOption, setter, otherValue, firstOption, firstValue) => {
      render(<TeamsPageContainer />);

      await userEvent.click(screen.getByRole('button', { name: trigger }));
      await userEvent.click(await screen.findByRole('menuitem', { name: otherOption }));
      expect(setters[setter]).toHaveBeenLastCalledWith(otherValue);

      await userEvent.click(screen.getByRole('button', { name: trigger }));
      await userEvent.click(await screen.findByRole('menuitem', { name: firstOption }));
      expect(setters[setter]).toHaveBeenLastCalledWith(firstValue);
    }
  );

  describe('with no result this season for any team (the off-season)', () => {
    beforeEach(() => {
      mockTeams.mockReturnValue({
        teams: [
          { id: 't1', name: 'Zeta', wins: 0, losses: 0, power_score: null },
          { id: 't2', name: 'Aces', wins: 0, losses: 0, power_score: null },
        ],
      });
    });

    it('lists A-Z and says why, without changing the saved Power Score sort', () => {
      render(<TeamsPageContainer />);

      expect(screen.getByText('teams all grid alpha')).toBeInTheDocument();
      expect(
        screen.getByText("No results this season yet · each card shows the team's last season")
      ).toHaveTextContent(/last season · A-Z$/);
      // The phone has its own Sort control right above, so it does not say it twice.
      expect(screen.getByText('· A-Z')).toHaveClass('hidden', 'sm:inline');
      expect(screen.getByRole('button', { name: /Sort:\s*A-Z/ })).toBeInTheDocument();
      expect(setters.setSortMode).not.toHaveBeenCalled();
    });

    it('keeps Power Score in the phone menu, off until the season has results', async () => {
      render(<TeamsPageContainer />);

      await userEvent.click(screen.getByRole('button', { name: /Sort:\s*A-Z/ }));
      const powerScore = await screen.findByRole('menuitem', { name: 'Power Score (in season)' });
      expect(powerScore).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(powerScore);
      expect(setters.setSortMode).not.toHaveBeenCalled();
    });

    it('goes back to the saved sort once one team has a result', () => {
      mockTeams.mockReturnValue({
        teams: [
          { id: 't1', name: 'Zeta', wins: 1, losses: 0, power_score: 0.6 },
          { id: 't2', name: 'Aces', wins: 0, losses: 0, power_score: null },
        ],
      });
      render(<TeamsPageContainer />);

      expect(screen.getByText('teams all grid rank')).toBeInTheDocument();
      expect(screen.queryByText(/No results this season yet/)).not.toBeInTheDocument();
    });
  });
});
