import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SeasonAccordion from '../SeasonAccordion';
import type { SeasonData } from '../useSeasonAccordionViewModel';

vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false }),
}));
const { fetchSeasonStatsForAccordion, fetchSeasonNight } = vi.hoisted(() => ({
  fetchSeasonStatsForAccordion: vi.fn(),
  fetchSeasonNight: vi.fn(),
}));
vi.mock('@/services/seasons/SeasonStatsService', () => ({
  SeasonStatsService: { fetchSeasonStatsForAccordion },
}));
vi.mock('@/services/history/SeasonNightService', () => ({ fetchSeasonNight }));
// Compare can show these teams today. The hidden one is not in this list.
vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: () => ({ data: [{ id: 'a' }, { id: 'b' }] }),
}));
vi.mock('../SeasonMetaBar', () => ({ default: () => null }));

const season = {
  id: 's1',
  name: 'Fall 2026',
  start_date: '2026-10-01',
  end_date: '2026-11-19',
  is_active: false,
};
const team = (team_id: string, team_name: string, division_name: string): SeasonData => ({
  team_id,
  team_name,
  division_name,
  season_id: 's1',
  match_wins: 1,
  match_losses: 1,
  game_wins: 2,
  game_losses: 2,
  power_score: 0.2,
  sos: null,
  champion: false,
  runner_up: false,
  playoff_rank: null,
  team_logo_url: null,
  team_image_url: null,
});
const match = (id: string, team1_id: string, team2_id: string) => ({
  id,
  date: '2026-10-15T23:30:00Z',
  team1_id,
  team2_id,
  winner_id: team1_id,
  team1_game_wins: 2,
  team2_game_wins: 1,
});

const show = (address: string) =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <SeasonAccordion season={season} />
      </QueryClientProvider>
    </MemoryRouter>
  );
const NIGHT = { level: 4, name: 'Thursday, October 15' } as const;

describe('the night a link names on a season', () => {
  beforeEach(() => {
    sessionStorage.clear();
    fetchSeasonStatsForAccordion.mockResolvedValue([
      team('a', 'Offdogs', 'Competitive'),
      team('b', "Cuzzo's Clinic", 'Competitive'),
      team('h', 'Zoo Pals', 'Hidden'),
    ]);
    fetchSeasonNight.mockResolvedValue([match('m1', 'a', 'b'), match('m2', 'b', 'h')]);
  });

  it('shows the results of that night, and names no hidden team', async () => {
    show('/history?night=2026-10-15#season-s1');
    const night = (await screen.findByRole('heading', NIGHT)).closest('details');
    if (!night) throw new Error('Expected the night to stand in a details element');
    expect(await within(night).findByText('2 results')).toBeInTheDocument();
    expect(fetchSeasonNight).toHaveBeenCalledWith('s1', '2026-10-15');
    expect(within(night).getAllByRole('listitem')[0]).toHaveTextContent(
      "Offdogs beat Cuzzo's Clinic 2–1"
    );
    expect(within(night).getAllByRole('listitem')[1]).toHaveTextContent(
      "Cuzzo's Clinic beat another team 2–1"
    );
    expect(screen.queryByText(/Zoo Pals/)).not.toBeInTheDocument();
    // The line of two listed teams opens that match. The hidden team's has no link.
    const links = within(night).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/compare?team1=a&team2=b&matches=all&match=m1',
    ]);
    expect(links[0]).toHaveAccessibleName("Offdogs beat Cuzzo's Clinic 2–1");
  });

  it.each([
    ['no night', '/history#season-s1'],
    ['a night of another season', '/history?night=2026-10-15#season-s2'],
    ['a night that is no real day', '/history?night=2026-10-32#season-s1'],
  ])('reads nothing for %s', async (_case, address) => {
    show(address);
    expect(await screen.findByText(/2 teams/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', NIGHT)).not.toBeInTheDocument();
    expect(fetchSeasonNight).not.toHaveBeenCalled();
  });

  it('says where the results of a playoff night are', async () => {
    fetchSeasonNight.mockResolvedValue([]);
    show('/history?night=2026-10-15#season-s1');
    expect(await screen.findByText(/No regular-season results are stored/)).toHaveTextContent(
      'A playoff night is in the playoff brackets.'
    );
  });

  it('offers another try after a failed read', async () => {
    fetchSeasonNight.mockRejectedValueOnce(new Error('down'));
    show('/history?night=2026-10-15#season-s1');
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('2 results')).toBeInTheDocument();
  });

  it('shows no night when the season itself did not load', async () => {
    fetchSeasonStatsForAccordion.mockRejectedValue(new Error('down'));
    show('/history?night=2026-10-15#season-s1');
    expect(
      await screen.findByText('Failed to load season data', {}, { timeout: 8000 })
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', NIGHT)).not.toBeInTheDocument();
  }, 10_000);
});
