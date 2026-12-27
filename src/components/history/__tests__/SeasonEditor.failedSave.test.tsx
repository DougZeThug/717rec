import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError, PartialSaveError } from '@/types/errors';

import SeasonAccordion from '../SeasonAccordion';

const { mockFetch, mockSave, mockToast } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  mockSave: vi.fn(),
  mockToast: vi.fn(),
}));

vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: true }),
}));
vi.mock('@/services/seasons/SeasonStatsService', () => ({
  SeasonStatsService: { fetchSeasonStatsForAccordion: mockFetch },
}));
vi.mock('@/services/teamSeasonStats/updates', () => ({ batchUpdateSeasonStats: mockSave }));
vi.mock('@/hooks/useToast', () => ({ toast: mockToast }));
vi.mock('../SeasonMetaBar', () => ({ default: () => null }));

const season = {
  id: 's1',
  name: 'Spring',
  start_date: '2025-01-01',
  end_date: '2025-03-01',
  is_active: false,
};

const row = (team_id: string, playoff_rank: number, division_name = 'Competitive') => ({
  team_id,
  season_id: 's1',
  team_name: team_id,
  team_logo_url: null,
  team_image_url: null,
  division_name,
  playoff_rank,
  match_wins: 0,
  match_losses: 0,
  game_wins: 0,
  game_losses: 0,
  sos: null,
  power_score: null,
  champion: false,
  runner_up: false,
});

/** Opens the editor and renames the one division, which changes both teams. */
const editBothTeams = async (champion = false) => {
  mockFetch.mockResolvedValue([{ ...row('Alpha', 1), champion }, row('Beta', 2)]);
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Routes>
        <Route path="/" element={<SeasonAccordion season={season} />} />
        <Route path="*" element={<p>Another page</p>} />
      </Routes>
    </QueryClientProvider>,
    { wrapper: MemoryRouter }
  );
  const user = userEvent.setup();
  await user.click(await screen.findByText('Full Season Recap'));
  await user.click(await screen.findByText('Edit Divisions'));
  await user.click(await screen.findByRole('button', { name: /rename/i }));
  const input = screen.getByRole('textbox');
  await user.clear(input);
  await user.type(input, 'Intermediate{Enter}');
  expect(await screen.findByText(/2 unsaved changes/)).toBeInTheDocument();
  return { user, client };
};

describe('History editor after a failed save', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.resetAllMocks();
  });

  it('keeps the edits when the connection drops, so the refresh fails too', async () => {
    const { user } = await editBothTeams();
    const offline = new DatabaseError('Failed to fetch');
    mockSave.mockRejectedValue(new PartialSaveError(['Alpha', 'Beta'], offline));
    mockFetch.mockRejectedValue(offline);

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(mockToast).toHaveBeenCalled(), { timeout: 8000 });
    expect(screen.getByText(/2 unsaved changes/)).toBeInTheDocument();
    expect(screen.queryByText('Failed to load season data')).not.toBeInTheDocument();
  }, 15_000);

  it('keeps the edit of a failed team when another refresh lands during the save', async () => {
    const { user, client } = await editBothTeams();
    let failSave: (reason: unknown) => void = () => undefined;
    mockSave.mockReturnValue(
      new Promise((_, reject) => {
        failSave = reject;
      })
    );
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    // Alpha is stored. The admin comes back to the tab, which reads the season again.
    mockFetch.mockResolvedValue([row('Alpha', 1, 'Intermediate'), row('Beta', 2)]);
    await act(() => client.refetchQueries({ queryKey: ['season-data', 's1'] }));
    mockFetch.mockResolvedValue([
      { ...row('Alpha', 1, 'Intermediate'), match_wins: 1 },
      row('Beta', 2),
    ]);
    failSave(new PartialSaveError(['Beta'], new DatabaseError('timeout')));

    await waitFor(() => expect(mockToast).toHaveBeenCalled());
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(3));
    // Alpha stays in the changes too, for one save or one Reset of the whole move.
    expect(screen.getByText(/2 unsaved changes/)).toBeInTheDocument();
  });

  it('writes every team of a failed save again, also when the fresh data holds its edit', async () => {
    const { user } = await editBothTeams();
    // Beta's standings were written, but the answer got lost.
    mockSave.mockRejectedValueOnce(new PartialSaveError(['Beta'], new DatabaseError('timeout')));
    mockFetch.mockResolvedValue([row('Alpha', 1, 'Intermediate'), row('Beta', 2, 'Intermediate')]);
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/2 unsaved changes/)).toBeInTheDocument();

    mockSave.mockResolvedValueOnce(undefined);
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(mockSave).toHaveBeenLastCalledWith([
      { team_id: 'Alpha', season_id: 's1', division_name: 'Intermediate', playoff_rank: 1 },
      { team_id: 'Beta', season_id: 's1', division_name: 'Intermediate', playoff_rank: 2 },
    ]);
    expect(await screen.findByText('Edit Divisions')).toBeInTheDocument();
  });

  it('warns on Cancel after a failed save, and Reset then Save writes the stored values', async () => {
    const { user } = await editBothTeams();
    mockSave.mockRejectedValueOnce(
      new PartialSaveError(['Alpha', 'Beta'], new DatabaseError('timeout'))
    );
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mockToast).toHaveBeenCalled());

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('half saved'));

    await user.click(screen.getByRole('button', { name: /reset/i }));
    expect(screen.getByText(/2 unsaved changes/)).toBeInTheDocument();
    mockSave.mockResolvedValueOnce(undefined);
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(mockSave).toHaveBeenLastCalledWith([
      { team_id: 'Alpha', season_id: 's1', division_name: 'Competitive', playoff_rank: 1 },
      { team_id: 'Beta', season_id: 's1', division_name: 'Competitive', playoff_rank: 2 },
    ]);
  });

  it('goes back to the order before a half saved move with Reset, then Save', async () => {
    const { user } = await editBothTeams();
    // Alpha's half is stored, Beta's is not. The fresh data holds one of each.
    mockSave.mockRejectedValueOnce(new PartialSaveError(['Beta'], new DatabaseError('timeout')));
    mockFetch.mockResolvedValue([row('Alpha', 1, 'Intermediate'), row('Beta', 2)]);
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(mockToast).toHaveBeenCalled());
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));

    await user.click(screen.getByRole('button', { name: /reset/i }));
    mockSave.mockResolvedValueOnce(undefined);
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(mockSave).toHaveBeenLastCalledWith([
      { team_id: 'Alpha', season_id: 's1', division_name: 'Competitive', playoff_rank: 1 },
      { team_id: 'Beta', season_id: 's1', division_name: 'Competitive', playoff_rank: 2 },
    ]);
  });
});

describe('History editor and a closed season', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.resetAllMocks();
  });

  it('keeps the edits while the season is closed', async () => {
    const { user } = await editBothTeams();
    const recap = screen.getByRole('button', { name: /full season recap/i });

    await user.click(recap);
    expect(recap).toHaveAttribute('aria-expanded', 'false');
    // Out of sight and out of the tab order, but not thrown away.
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();

    await user.click(recap);
    expect(screen.getByRole('button', { name: /save changes/i })).toBeInTheDocument();
    expect(screen.getByText(/2 unsaved changes/)).toBeVisible();
  });

  it.each(['Alpha', 'Spring playoff brackets'])(
    'asks before the summary link %s throws the edits away',
    async (name) => {
      const { user } = await editBothTeams(true);
      // The summary stays on the page while the editor is out of sight.
      await user.click(screen.getByRole('button', { name: /full season recap/i }));
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

      await user.click(screen.getByRole('link', { name }));
      expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/unsaved changes to this season/));
      expect(screen.queryByText('Another page')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /full season recap/i }));
      expect(screen.getByText(/2 unsaved changes/)).toBeVisible();

      confirm.mockReturnValue(true);
      await user.click(screen.getByRole('link', { name }));
      expect(await screen.findByText('Another page')).toBeInTheDocument();
      expect(confirm).toHaveBeenCalledTimes(2);
    }
  );
});
