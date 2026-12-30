// The matchers' types: tsconfig.tests.json does not load src/setupTests.ts.
import '@testing-library/jest-dom/vitest';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LastSeasonCards from '@/components/teams/LastSeasonCards';
import TeamsPageContainer from '@/components/teams/TeamsPageContainer';
import { useTeamSeasonResults } from '@/hooks/teams/useTeamSeasonResults';
import type { Team } from '@/types';
import type { LeagueSeasonResult } from '@/types/teamAdvancedStats';

/**
 * The off-season Teams page end to end, from the two reads to the cards: the
 * league-wide last-season read, the A-Z sort with the saved Power Score sort
 * kept, a first result of the new season, a failed read, and the same last
 * season on a Teams card as on the team page.
 */

const { mockFetchTeams, mockFetchAll, mockFetchTeam } = vi.hoisted(() => ({
  mockFetchTeams: vi.fn(),
  mockFetchAll: vi.fn(),
  mockFetchTeam: vi.fn(),
}));

vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamsWithOptions: mockFetchTeams,
}));
vi.mock('@/services/teamSeasonStats/fetchTeamSeasonResults', () => ({
  fetchAllTeamSeasonResults: mockFetchAll,
  fetchTeamSeasonResults: mockFetchTeam,
}));
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => false }));
vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false }),
}));
vi.mock('@/hooks/useDivisions', () => ({ useDivisions: () => ({ divisions: [] }) }));
vi.mock('@/hooks/useScrollRestoration', () => ({ default: vi.fn() }));

/** Off-season: v_team_details gives every team 0-0 and no Power Score. */
const offSeasonTeam = (id: string, name: string): Team => ({
  id,
  name,
  wins: 0,
  losses: 0,
  power_score: null,
  divisionName: 'Competitive',
});
const TEAMS = [
  offSeasonTeam('z', 'Zeta Club'),
  offSeasonTeam('a', 'Aces'),
  offSeasonTeam('m', 'Middle Men'),
  offSeasonTeam('n', 'New Kids'),
];

const START: Record<string, string> = {
  'fall-2025': '2025-09-01',
  'summer-2026': '2026-06-01',
  'fall-2026': '2026-09-01',
};
const NAME: Record<string, string> = {
  'fall-2025': 'Fall 2025',
  'summer-2026': 'Summer 2026',
  'fall-2026': 'Fall 2026',
};
const result = (
  teamId: string,
  seasonId: string,
  [matchWins, matchLosses]: [number, number],
  [gameWins, gameLosses]: [number, number] = [matchWins * 2, matchLosses * 2]
): LeagueSeasonResult => ({
  teamId,
  seasonId,
  seasonName: NAME[seasonId],
  seasonStartDate: START[seasonId],
  divisionName: 'Competitive',
  matchWins,
  matchLosses,
  gameWins,
  gameLosses,
  // The SQL stores no Power Score without a match won or lost.
  powerScore: matchWins + matchLosses > 0 ? 60 : null,
  playoffRank: null,
  isChampion: false,
  isRunnerUp: false,
});
// In read order (season id, then team id), not newest first.
const LEAGUE = [
  result('a', 'fall-2025', [3, 5]),
  result('a', 'fall-2026', [12, 4]),
  result('m', 'fall-2026', [0, 0], [2, 2]), // ties only
  result('z', 'fall-2026', [0, 0], [0, 0]), // a season row with no result
  result('m', 'summer-2026', [7, 9]),
  result('z', 'summer-2026', [9, 7]),
];

/** The team page's per-team read: the team's rows, newest season first. */
const teamRead = (teamId: string) =>
  LEAGUE.filter((row) => row.teamId === teamId).sort((x, y) =>
    (y.seasonStartDate ?? '').localeCompare(x.seasonStartDate ?? '')
  );

const TeamPageCards: React.FC<{ teamId: string }> = ({ teamId }) => {
  const seasons = useTeamSeasonResults(teamId);
  return (
    <LastSeasonCards
      seasons={seasons.data}
      isLoading={seasons.isLoading}
      error={seasons.error}
      onRetry={() => {
        seasons.refetch().catch(() => undefined);
      }}
      fallback={<p>Current cards</p>}
    />
  );
};

const renderPage = (extra?: React.ReactNode) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TeamsPageContainer />
        {extra}
      </MemoryRouter>
    </QueryClientProvider>
  );
  return queryClient;
};

const card = (name: string) =>
  within(screen.getByRole('heading', { name }).closest('.paper-panel') as HTMLElement);
const cardOrder = () =>
  screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);

describe('Teams page off-season (integration)', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('teamsSortMode', JSON.stringify('rank'));
    mockFetchTeams.mockResolvedValue(TEAMS);
    mockFetchAll.mockResolvedValue(LEAGUE);
    mockFetchTeam.mockImplementation((teamId: string) => Promise.resolve(teamRead(teamId)));
  });

  it("lists A-Z with each team's last season, in one read, and keeps the saved sort", async () => {
    renderPage();

    expect(await screen.findByText('12–4')).toBeInTheDocument();
    expect(cardOrder()).toEqual(['Aces', 'Middle Men', 'New Kids', 'Zeta Club']);
    expect(
      screen.getByText("No results this season yet · each card shows the team's last season")
    ).toHaveTextContent('last season · A-Z');
    expect(localStorage.getItem('teamsSortMode')).toBe(JSON.stringify('rank'));

    expect(card('Aces').getByText('Fall 2026')).toBeInTheDocument();
    expect(card('Aces').getByText('12–4')).toBeInTheDocument();
    expect(card('Middle Men').getByText('Ties only')).toBeInTheDocument();
    expect(card('New Kids').getByText('New team')).toBeInTheDocument();
    expect(card('New Kids').getByText('No games yet')).toBeInTheDocument();
    // A blank newest season row is skipped for the last one with a result.
    expect(card('Zeta Club').getByText('Summer 2026')).toBeInTheDocument();
    expect(card('Zeta Club').getByText('9–7')).toBeInTheDocument();
    expect(screen.queryByText('0-0')).not.toBeInTheDocument();

    expect(mockFetchAll).toHaveBeenCalledTimes(1);
  });

  it("switches only the card of a team with the new season's first result", async () => {
    const queryClient = renderPage();
    expect(await screen.findByText('12–4')).toBeInTheDocument();

    act(() => {
      // The full list (Hidden too): the plain list is read from it.
      queryClient.setQueryData(
        ['teams', { includeHidden: true }],
        TEAMS.map((team) =>
          team.id === 'z' ? { ...team, wins: 1, losses: 0, power_score: 55 } : team
        )
      );
    });

    // The cache tells its readers on the next tick, and the new sort redraws the list.
    await waitFor(() => expect(card('Zeta Club').getByText('1-0')).toBeInTheDocument());
    expect(card('Zeta Club').getByText('55.0')).toBeInTheDocument();
    expect(card('Zeta Club').queryByText('Summer 2026')).not.toBeInTheDocument();
    expect(card('Aces').getByText('12–4')).toBeInTheDocument();
    expect(card('New Kids').getByText('No games yet')).toBeInTheDocument();
    // The season has a result: the saved Power Score sort applies again.
    expect(cardOrder()[0]).toBe('Zeta Club');
    expect(screen.queryByText(/No results this season yet/)).not.toBeInTheDocument();
    expect(mockFetchAll).toHaveBeenCalledTimes(1);
  });

  it('says the record is unavailable when the read fails, with one Try again', async () => {
    mockFetchAll.mockRejectedValueOnce(new Error('network down'));
    renderPage();

    expect(await screen.findByText('Last-season records could not load')).toBeInTheDocument();
    expect(screen.getAllByText('Unavailable')).toHaveLength(4);
    expect(screen.queryByText('0-0')).not.toBeInTheDocument();
    const retry = screen.getAllByRole('button', { name: 'Try again' });
    expect(retry).toHaveLength(1);

    await userEvent.click(retry[0]);

    expect(await screen.findByText('12–4')).toBeInTheDocument();
    expect(screen.queryByText('Unavailable')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(mockFetchAll).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a', 'Aces', 'Fall 2026', '12', '4'],
    ['z', 'Zeta Club', 'Summer 2026', '9', '7'],
  ])(
    'shows %s the same last season on its Teams card as on its team page',
    async (teamId, name, season, wins, losses) => {
      renderPage(<TeamPageCards teamId={teamId} />);

      expect(await screen.findByText(`Last season · ${season}`)).toBeInTheDocument();
      expect(screen.getByText(`${wins}-${losses}`)).toBeInTheDocument();
      expect(await card(name).findByText(season)).toBeInTheDocument();
      expect(card(name).getByText(`${wins}–${losses}`)).toBeInTheDocument();
    }
  );

  it('shows a ties-only season as ties only on both the card and the team page', async () => {
    renderPage(<TeamPageCards teamId="m" />);

    expect(await screen.findByText('Ties only — no wins or losses')).toBeInTheDocument();
    expect(screen.getByText('Last season · Fall 2026')).toBeInTheDocument();
    expect(await card('Middle Men').findByText('Ties only')).toBeInTheDocument();
    expect(card('Middle Men').getByText('Fall 2026')).toBeInTheDocument();
  });
});
