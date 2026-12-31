import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Team } from '@/types';

const mockUseTeamManagement = vi.hoisted(() => vi.fn());
const mockUseDivisions = vi.hoisted(() => vi.fn());

type TeamListMockProps = { teams: Team[]; isLoading: boolean };
type TeamsByDivisionMockProps = { teamsByDivision: Record<string, Team[]>; isLoading: boolean };

type TeamManagementState = {
  teams: Team[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
  teamToEdit: Team | null;
  setTeamToEdit: (team: Team | null) => void;
  deleteTeamId: string | null;
  setDeleteTeamId: (id: string | null) => void;
  isDeleting: boolean;
  handleUpdateTeam: () => Promise<void>;
  handleDeleteTeam: () => void;
};

vi.mock('@/hooks/useTeamManagement', () => ({ useTeamManagement: () => mockUseTeamManagement() }));
vi.mock('@/hooks/useDivisions', () => ({ useDivisions: () => mockUseDivisions() }));
vi.mock('@/utils/teamGrouping', () => ({
  groupTeamsByDisplayDivision: (teams: Team[]) => ({
    Alpha: teams.filter((t) => t.division_id === 'd1'),
  }),
}));
vi.mock('../TeamList', () => ({
  TeamList: ({ teams, isLoading }: TeamListMockProps) => (
    <div>
      {isLoading
        ? 'Loading teams...'
        : teams.length
          ? teams.map((t) => t.name).join(', ')
          : 'No teams yet'}
    </div>
  ),
}));
vi.mock('../TeamsByDivision', () => ({
  TeamsByDivision: ({ teamsByDivision, isLoading }: TeamsByDivisionMockProps) => (
    <div
      data-testid="grouped"
      data-order={Object.values(teamsByDivision)
        .map((teams) => teams.map((t) => t.name).join(','))
        .join('|')}
    >
      {isLoading
        ? 'Loading grouped teams...'
        : Object.keys(teamsByDivision).length
          ? 'Grouped teams loaded'
          : 'No grouped teams'}
    </div>
  ),
}));

vi.mock('@/components/teams/TeamEditForm', () => ({
  TeamEditForm: ({ team, onCancel }: { team: Team; onCancel: () => void }) => (
    <div>
      <span>Editing {team.name}</span>
      <button type="button" onClick={onCancel}>
        Cancel edit
      </button>
    </div>
  ),
}));

import TeamsContainer from '../TeamsContainer';

const base: TeamManagementState = {
  teams: [],
  isLoading: false,
  error: null,
  refetch: vi.fn(),
  teamToEdit: null,
  setTeamToEdit: vi.fn(),
  deleteTeamId: null,
  setDeleteTeamId: vi.fn(),
  isDeleting: false,
  handleUpdateTeam: vi.fn().mockImplementation(() => Promise.resolve()),
  handleDeleteTeam: vi.fn(),
};

describe('TeamsContainer integration states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseDivisions.mockReturnValue({ divisions: [] });
    mockUseTeamManagement.mockReturnValue({ ...base });
  });

  it('shows loading state', () => {
    mockUseTeamManagement.mockReturnValue({ ...base, isLoading: true });
    render(<TeamsContainer displayMode="all" viewMode="grid" sortMode="rank" />);
    expect(screen.getByText(/loading teams/i)).toBeInTheDocument();
  });

  it('shows empty state', () => {
    render(<TeamsContainer displayMode="all" viewMode="grid" sortMode="rank" />);
    expect(screen.getByText('No teams yet')).toBeInTheDocument();
  });

  it('shows populated teams and sorting alpha', () => {
    const teams = [
      { id: '2', name: 'Zeta', wins: 0, losses: 0, players: [] },
      { id: '1', name: 'Alpha', wins: 0, losses: 0, players: [] },
    ] as Team[];
    mockUseTeamManagement.mockReturnValue({ ...base, teams });

    render(<TeamsContainer displayMode="all" viewMode="grid" sortMode="alpha" />);
    expect(screen.getByText('Alpha, Zeta')).toBeInTheDocument();
  });

  // The one sort: by Power Score, or A-Z (which the page also uses when no
  // team has a result this season), for the whole list and in each division.
  it.each([
    ['rank', 'Zeta,Alpha,Mid'],
    ['alpha', 'Alpha,Mid,Zeta'],
  ] as const)('sorts the grouped divisions once, by %s', (sortMode, order) => {
    const teams = [
      { id: '1', name: 'Alpha', division_id: 'd1', power_score: 10 },
      { id: '2', name: 'Zeta', division_id: 'd1', power_score: 90 },
      { id: '3', name: 'Mid', division_id: 'd1', power_score: null },
    ] as Team[];
    mockUseTeamManagement.mockReturnValue({ ...base, teams });

    render(<TeamsContainer displayMode="grouped" viewMode="grid" sortMode={sortMode} />);
    expect(screen.getByTestId('grouped')).toHaveAttribute('data-order', order);
  });

  describe('with a search', () => {
    const teams = [
      { id: '1', name: 'Hole Enchilada Dogs', division_id: 'd1', power_score: 90 },
      { id: '2', name: 'Offdogs', division_id: 'd2', power_score: 95 },
      { id: '3', name: 'Wrong Hole', division_id: 'd1', power_score: 10 },
    ] as Team[];
    const search = (text: string, onClear = vi.fn()) => ({ text, onClear });

    it.each(['all', 'grouped'] as const)(
      'lists the found teams, best match first, in the view "%s"',
      (displayMode) => {
        mockUseTeamManagement.mockReturnValue({ ...base, teams });
        const view = { displayMode, viewMode: 'grid', sortMode: 'rank' } as const;
        const { rerender } = render(<TeamsContainer {...view} search={search('wrong hole')} />);
        expect(screen.getByText(/^Wrong Hole/)).toBeVisible();
        expect(screen.queryByText(/Offdogs/)).not.toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent(/^\d teams? found$/);

        rerender(<TeamsContainer {...view} search={search('')} />);
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
        if (displayMode === 'grouped') expect(screen.getByTestId('grouped')).toBeVisible();
        else expect(screen.getByText('Offdogs, Hole Enchilada Dogs, Wrong Hole')).toBeVisible();
      }
    );

    it('says that no team matches, and clears', async () => {
      const onClear = vi.fn();
      mockUseTeamManagement.mockReturnValue({ ...base, teams });
      render(
        <TeamsContainer
          displayMode="grouped"
          viewMode="grid"
          sortMode="rank"
          search={search('zoo pals', onClear)}
        />
      );
      expect(screen.getByRole('status')).toHaveTextContent('No team matches “zoo pals”.');
      expect(screen.queryByText('No teams yet')).not.toBeInTheDocument();
      expect(screen.getByTestId('grouped')).not.toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
      expect(onClear).toHaveBeenCalledTimes(1);
    });

    it('claims nothing while the teams load, or when they did not load', () => {
      mockUseTeamManagement.mockReturnValue({ ...base, isLoading: true });
      const view = { displayMode: 'grouped', viewMode: 'grid', sortMode: 'rank' } as const;
      const { rerender } = render(<TeamsContainer {...view} search={search('hole')} />);
      expect(screen.getByText(/loading teams/i)).toBeVisible();
      expect(screen.getByRole('status')).toBeEmptyDOMElement();

      mockUseTeamManagement.mockReturnValue({ ...base, error: new Error('boom') });
      rerender(<TeamsContainer {...view} search={search('hole')} />);
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it.each(['grouped', 'all'] as const)(
      'offers the read again when the last one failed and no older team matches (%s)',
      async (displayMode) => {
        const refetch = vi.fn();
        const failed = { ...base, teams, error: new Error('boom'), refetch };
        mockUseTeamManagement.mockReturnValue(failed);
        const view = { displayMode, viewMode: 'grid', sortMode: 'rank' } as const;
        const { rerender } = render(<TeamsContainer {...view} search={search('new team')} />);
        await userEvent.click(screen.getByRole('button', { name: /try again/i }));
        expect(refetch).toHaveBeenCalledTimes(1);

        // A team of the older read still helps the reader.
        rerender(<TeamsContainer {...view} search={search(teams[0].name)} />);
        expect(screen.getByText(teams[0].name)).toBeVisible();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      }
    );
  });

  it('opens delete dialog and confirms action', async () => {
    const handleDeleteTeam = vi.fn();
    mockUseTeamManagement.mockReturnValue({ ...base, deleteTeamId: 't1', handleDeleteTeam });
    render(<TeamsContainer displayMode="all" viewMode="grid" sortMode="rank" />);
    await userEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(handleDeleteTeam).toHaveBeenCalled();
  });

  it('shows the edit form and closes it on cancel', async () => {
    const setTeamToEdit = vi.fn();
    const teamToEdit = { id: 't1', name: 'Alpha', wins: 0, losses: 0, players: [] } as Team;
    mockUseTeamManagement.mockReturnValue({ ...base, teamToEdit, setTeamToEdit });
    render(<TeamsContainer displayMode="all" viewMode="grid" sortMode="rank" />);
    // The edit form is admin-only, so it loads on demand.
    expect(await screen.findByText('Editing Alpha')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel edit' }));
    expect(setTeamToEdit).toHaveBeenCalledWith(null);
  });

  it('shows a retryable error state in grouped mode when the fetch fails', async () => {
    const refetch = vi.fn();
    mockUseTeamManagement.mockReturnValue({ ...base, error: new Error('boom'), refetch });
    render(<TeamsContainer displayMode="grouped" viewMode="grid" sortMode="rank" />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/couldn't load the teams/i)).toBeInTheDocument();
    // Grouped view must not fall through to the "no teams" division message.
    expect(screen.queryByText('Grouped teams loaded')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
