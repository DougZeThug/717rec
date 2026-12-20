import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Team } from '@/types';

// The admin's team form downloads on first open. Here the download fails (a
// dropped signal at the venue).
vi.mock('@/components/teams/TeamEditForm', () => {
  throw new TypeError('Failed to fetch dynamically imported module: /assets/TeamEditForm.js');
});

const mockUseTeamManagement = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useTeamManagement', () => ({ useTeamManagement: () => mockUseTeamManagement() }));
vi.mock('@/hooks/useDivisions', () => ({ useDivisions: () => ({ divisions: [] }) }));
vi.mock('../TeamList', () => ({
  TeamList: ({ teams }: { teams: Team[] }) => <div>{teams.map((t) => t.name).join(', ')}</div>,
}));

import TeamsContainer from '../TeamsContainer';

const teamToEdit = { id: 't1', name: 'Alpha', wins: 0, losses: 0, players: [] } as Team;

describe('TeamsContainer when the team form does not download', () => {
  beforeEach(() => {
    // React logs the error the form's boundary catches. That failure is the point.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says so, keeps the team list, and closes the edit on Close', async () => {
    const setTeamToEdit = vi.fn();
    mockUseTeamManagement.mockReturnValue({
      teams: [teamToEdit],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      teamToEdit,
      setTeamToEdit,
      deleteTeamId: null,
      setDeleteTeamId: vi.fn(),
      isDeleting: false,
      handleUpdateTeam: vi.fn(),
      handleDeleteTeam: vi.fn(),
    });
    const user = userEvent.setup();

    render(<TeamsContainer displayMode="all" viewMode="grid" sortMode="alpha" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('The team form could not load');
    expect(screen.getByText('Alpha')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(setTeamToEdit).toHaveBeenCalledWith(null);
  });
});
