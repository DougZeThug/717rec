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

const { mockFetchTeams, mockFetchAll, mockFetchTeam, mockFetchResults } = vi.hoisted(() => ({
  mockFetchResults: vi.fn(),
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
vi.mock('@/services/history/RecordBookService', () => ({
  fetchSeasonResults: mockFetchResults,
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
  isOver: true,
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

/** The results of the Aces' last season: as many wins and losses, all 2–0. */
const resultsOf = ([wins, losses]: [number, number]) => ({
  brackets: [],
  playoffMatches: [],
  regularMatches: Array.from({ length: wins + losses }, (_, index) => ({
    id: `m${index}`,
    seasonId: 'fall-2026',
    date: null,
    team1Id: 'a',
    team2Id: 'elsewhere',
    winnerId: index < wins ? 'a' : 'elsewhere',
    games: index < wins ? ([2, 0] as const) : ([0, 2] as const),
  })),
});

const card = (name: string) =>
  within(screen.getByRole('heading', { name }).closest('.paper-panel') as HTMLElement);
const loadedCard = async (name: string) => {
  await screen.findByRole('heading', { name });
  return card(name);
};
const cardOrder = () =>
  screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);

describe('Teams page off-season (integration)', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('teamsSortMode', JSON.stringify('rank'));
    mockFetchTeams.mockResolvedValue(TEAMS);
    mockFetchAll.mockResolvedValue(LEAGUE);
    mockFetchResults.mockResolvedValue(resultsOf([12, 4]));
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

  it('counts a record again when a result of a closed season was corrected, in one read', async () => {
    mockFetchResults.mockResolvedValue(resultsOf([11, 5]));
    renderPage();

    expect(await (await loadedCard('Aces')).findByText('11–5')).toBeInTheDocument();
    expect(card('Aces').getByText('Under review')).toBeInTheDocument();
    expect(card('Aces').queryByText('60.0')).not.toBeInTheDocument();
    // A team whose results are not all there keeps its record.
    expect(card('Zeta Club').getByText('9–7')).toBeInTheDocument();
    expect(mockFetchResults).toHaveBeenCalledTimes(1);
    expect(mockFetchResults).toHaveBeenCalledWith(['fall-2026', 'summer-2026']);
  });

  it('asks for no season of a team that is not on the page', async () => {
    mockFetchAll.mockResolvedValue([...LEAGUE, result('left-long-ago', 'fall-2025', [8, 2])]);
    renderPage();
    await (await loadedCard('Aces')).findByText('12–4');
    await waitFor(() => expect(mockFetchResults).toHaveBeenCalled());
    expect(mockFetchResults).toHaveBeenCalledWith(['fall-2026', 'summer-2026']);
  });

  it('gives no record when the results deny it and do not hold the right one', async () => {
    mockFetchResults.mockResolvedValue(resultsOf([13, 4]));
    renderPage();

    expect(await (await loadedCard('Aces')).findAllByText('Under review')).toHaveLength(2);
    expect(card('Aces').queryByText(/12–4|13–4/)).not.toBeInTheDocument();
  });

  it('keeps the stored records when the results do not load, and checks them on the next read', async () => {
    mockFetchResults.mockRejectedValueOnce(new Error('network down'));
    const client = renderPage();
    expect(await (await loadedCard('Aces')).findByText('12–4')).toBeInTheDocument();
    expect(card('Aces').getByText('60.0')).toBeInTheDocument();

    mockFetchResults.mockResolvedValue(resultsOf([11, 5]));
    await client.invalidateQueries({ queryKey: ['team-season-results'] });
    expect(await (await loadedCard('Aces')).findByText('11–5')).toBeInTheDocument();
  });

  it('keeps a known correction when the next read of the results fails', async () => {
    mockFetchResults.mockResolvedValueOnce(resultsOf([11, 5]));
    const client = renderPage();
    expect(await (await loadedCard('Aces')).findByText('11–5')).toBeInTheDocument();

    mockFetchResults.mockRejectedValue(new Error('network down'));
    await act(() => client.invalidateQueries({ queryKey: ['team-season-results'] }));
    expect(mockFetchResults).toHaveBeenCalledTimes(2);
    expect(card('Aces').getByText('11–5')).toBeInTheDocument();
  });

  it('does not use results from before the league corrected the stored record', async () => {
    const client = renderPage();
    expect(await (await loadedCard('Aces')).findByText('12–4')).toBeInTheDocument();
    await waitFor(() => expect(mockFetchResults).toHaveBeenCalledTimes(1));

    // The record is right now. The results that this page holds are older, and do not load again.
    mockFetchResults.mockRejectedValue(new Error('network down'));
    mockFetchAll.mockResolvedValue(
      LEAGUE.map((row) =>
        row.teamId === 'a' && row.seasonId === 'fall-2026'
          ? { ...row, matchWins: 11, matchLosses: 5, gameWins: 22, gameLosses: 10 }
          : row
      )
    );
    await act(() => client.invalidateQueries({ queryKey: ['team-season-results'] }));
    expect(await card('Aces').findByText('11–5')).toBeInTheDocument();
    expect(card('Aces').getByText('60.0')).toBeInTheDocument();
    expect(card('Aces').queryByText('12–4')).not.toBeInTheDocument();
  });

  it('puts a season of only ties under review when a tie was corrected to a win', async () => {
    const [match] = resultsOf([1, 0]).regularMatches;
    mockFetchResults.mockResolvedValue({
      ...resultsOf([0, 0]),
      regularMatches: [{ ...match, team1Id: 'm', winnerId: 'm' }],
    });
    renderPage();

    expect(await (await loadedCard('Middle Men')).findAllByText('Under review')).toHaveLength(2);
    expect(card('Middle Men').queryByText('Ties only')).not.toBeInTheDocument();
  });

  it('does not check a season that still runs', async () => {
    mockFetchAll.mockResolvedValue(LEAGUE.map((row) => ({ ...row, isOver: false })));
    renderPage();
    expect(await (await loadedCard('Aces')).findByText('12–4')).toBeInTheDocument();
    expect(mockFetchResults).not.toHaveBeenCalled();
  });
});
