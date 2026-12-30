import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import React from 'react';
import { Link, MemoryRouter, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SeasonAccordion from '../SeasonAccordion';
import { SeasonData, useSeasonAccordionViewModel } from '../useSeasonAccordionViewModel';

vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: true }),
}));

const { fetchSeasonStatsForAccordion, fetchRecordBookSource } = vi.hoisted(() => ({
  fetchSeasonStatsForAccordion: vi.fn(),
  fetchRecordBookSource: vi.fn(),
}));
vi.mock('@/services/history/RecordBookService', () => ({ fetchRecordBookSource }));
vi.mock('@/services/seasons/SeasonStatsService', () => ({
  SeasonStatsService: { fetchSeasonStatsForAccordion },
}));
vi.mock('../SeasonMetaBar', () => ({
  default: ({ seasonData }: { seasonData: { team_name: string }[] }) => (
    <ul aria-label="meta bar">
      {seasonData.map((team) => (
        <li key={team.team_name}>{team.team_name}</li>
      ))}
    </ul>
  ),
}));
vi.mock('../DivisionPanel', () => ({
  default: ({ divisionName }: { divisionName: string }) => <div>{divisionName}</div>,
}));
vi.mock('../editing/EditModeContainer', () => ({ default: () => <div>edit mode</div> }));

const season = {
  id: 's1',
  name: 'Spring',
  start_date: '2025-01-01',
  end_date: '2025-03-01',
  is_active: false,
};
const makeRow = (divisionName: string | null): SeasonData => ({
  team_id: 'row-1',
  division_name: divisionName,
  champion: false,
  team_name: 'Row Team',
  match_wins: 1,
  match_losses: 1,
  game_wins: 2,
  game_losses: 2,
  power_score: 0.2,
  season_id: 's1',
  sos: null,
  runner_up: false,
  playoff_rank: null,
  team_logo_url: null,
  team_image_url: null,
});
const EMPTY_SEASON_MESSAGE = 'No standings recorded for this season';
const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        {ui}
      </QueryClientProvider>
    </MemoryRouter>
  );

describe('useSeasonAccordionViewModel', () => {
  it('excludes hidden divisions from groups and team counts, computes highlights', () => {
    const data: SeasonData[] = [
      {
        team_id: '1',
        division_name: 'Hidden Alpha',
        champion: true,
        team_name: 'A',
        match_wins: 5,
        match_losses: 1,
        game_wins: 11,
        game_losses: 3,
        power_score: 0.5,
        season_id: 's1',
        sos: null,
        runner_up: false,
        playoff_rank: null,
        team_logo_url: null,
        team_image_url: null,
      },
      {
        team_id: '2',
        division_name: 'Competitive',
        champion: false,
        team_name: 'B',
        match_wins: 9,
        match_losses: 1,
        game_wins: 7,
        game_losses: 3,
        power_score: 0.9,
        season_id: 's1',
        sos: null,
        runner_up: false,
        playoff_rank: null,
        team_logo_url: null,
        team_image_url: null,
      },
      {
        team_id: '3',
        division_name: 'Casual',
        champion: false,
        team_name: 'C',
        match_wins: 3,
        match_losses: 5,
        game_wins: 15,
        game_losses: 8,
        power_score: 0.2,
        season_id: 's1',
        sos: null,
        runner_up: false,
        playoff_rank: null,
        team_logo_url: null,
        team_image_url: null,
      },
    ];

    const { result } = renderHook(() => useSeasonAccordionViewModel(season, data));
    expect(result.current.teamCount).toBe(2);
    expect(Object.keys(result.current.divisionData)).toEqual(['Competitive', 'Casual']);
    const { highlights } = result.current;
    if (!highlights) throw new Error('Expected highlights to be defined');
    expect(highlights.mostWins?.team_name).toBe('B');
    expect(highlights.highestScore?.team_name).toBe('B');
    expect(highlights.mostGameWins?.team_name).toBe('C');
  });
});

describe('the team that led a season', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });
  afterEach(() => {
    fetchSeasonStatsForAccordion.mockReset();
  });

  const team = (id: string, wins: number, games: number, power: number | null): SeasonData => ({
    ...makeRow('Competitive'),
    team_id: id,
    team_name: id,
    match_wins: wins,
    game_wins: games,
    power_score: power,
  });
  const best = team('Best', 15, 32, 0.853);
  const other = team('Other', 14, 30, 0.8);
  const leaderOf = (
    rows: SeasonData[],
    change: { is_active?: boolean; playoffs_active?: boolean } = {}
  ) =>
    renderHook(() => useSeasonAccordionViewModel({ ...season, ...change }, rows)).result.current
      .highlights?.leader ?? null;

  it('is the one team ahead of all others in all three figures', () => {
    expect(leaderOf([other, best])).toBe(best);
    // An unrated team does not stop it.
    expect(leaderOf([best, team('Unrated', 0, 0, null)])).toBe(best);
  });

  it.each([
    ['match wins', team('Tied', 15, 30, 0.8)],
    ['game wins', team('Tied', 14, 32, 0.8)],
    ['Power Score', team('Tied', 14, 30, 0.853)],
  ])('is nobody when two teams tie on %s', (_figure, tied) => {
    expect(leaderOf([best, tied])).toBeNull();
    expect(leaderOf([tied, best])).toBeNull();
  });

  it('is nobody when the figures have different leaders, or no Power Score', () => {
    expect(leaderOf([best, team('Strong', 14, 30, 0.9)])).toBeNull();
    expect(leaderOf([team('Unrated', 15, 32, null), team('Other', 1, 2, null)])).toBeNull();
    expect(leaderOf([team('Zero', 15, 32, 0)])).toBeNull();
  });

  it('is nobody while the season or its playoffs still run', () => {
    expect(leaderOf([best, other], { is_active: true })).toBeNull();
    expect(leaderOf([best, other], { playoffs_active: true })).toBeNull();
  });

  // Spring 2026 and Fall 2025 really ended this way.
  it('keeps the three lines on the page for tied leaders and for a running season', async () => {
    fetchSeasonStatsForAccordion.mockResolvedValue([best, team('Tied', 15, 30, 0.8)]);
    const tiedPage = wrap(<SeasonAccordion season={season} />);
    expect(await screen.findByText('Most Wins')).toBeInTheDocument();
    expect(screen.queryByText(/led Spring/)).not.toBeInTheDocument();
    tiedPage.unmount();

    fetchSeasonStatsForAccordion.mockResolvedValue([best, other]);
    wrap(<SeasonAccordion season={{ ...season, is_active: true }} />);
    expect(await screen.findByText('Most Wins')).toBeInTheDocument();
    expect(screen.queryByText(/led Spring/)).not.toBeInTheDocument();
  });

  it('prints the sentence for a finished season one team led', async () => {
    fetchSeasonStatsForAccordion.mockResolvedValue([best, other]);
    wrap(<SeasonAccordion season={season} />);
    expect((await screen.findByRole('link', { name: 'Best' })).parentElement).toHaveTextContent(
      'Best led Spring with 15 match wins, 32 game wins and a Power Score of 85.3.'
    );
    expect(screen.queryByText('Most Wins')).not.toBeInTheDocument();
  });
});

describe('a season with a result that was corrected later', () => {
  // A beat B, B beat C, A beat C. The row of A and B is from before the first
  // one was turned round.
  const team = (id: string, wins: number, losses: number): SeasonData => ({
    ...makeRow('Competitive'),
    team_id: id,
    team_name: `Team ${id}`,
    match_wins: wins,
    match_losses: losses,
    game_wins: wins * 2,
    game_losses: losses * 2,
    power_score: wins / 4,
  });
  const rows = [{ ...team('A', 2, 0), champion: true }, team('B', 1, 1), team('C', 0, 2)];
  const beats = (winnerId: string, loserId: string) => ({
    id: `${winnerId}${loserId}`,
    seasonId: 's1',
    date: '2025-02-01T00:00:00Z',
    team1Id: winnerId,
    team2Id: loserId,
    winnerId,
  });
  const book = {
    seasons: [
      { id: 's1', name: 'Spring', startDate: '2025-01-01', isActive: false, playoffsActive: false },
    ],
    teams: [],
    brackets: [],
    playoffMatches: [],
    regularMatches: [beats('B', 'A'), beats('B', 'C'), beats('A', 'C')],
    seasonStats: rows.map((row) => ({
      teamId: row.team_id,
      seasonId: 's1',
      champion: row.champion,
      divisionName: row.division_name,
      matchWins: row.match_wins,
      matchLosses: row.match_losses,
      gameWins: row.game_wins,
      gameLosses: row.game_losses,
      powerScore: row.power_score,
    })),
  };
  beforeEach(() => {
    sessionStorage.clear();
    fetchSeasonStatsForAccordion.mockResolvedValue(rows);
  });
  afterEach(() => {
    fetchSeasonStatsForAccordion.mockReset();
    fetchRecordBookSource.mockReset();
  });

  it('counts the wins again and names nobody for the figures it cannot count', async () => {
    fetchRecordBookSource.mockResolvedValue(book);
    wrap(<SeasonAccordion season={season} />);

    expect((await screen.findByText('Most Wins')).parentElement).toHaveTextContent(
      'Most WinsTeam B(2)'
    );
    for (const label of ['Best Power Score', 'Most Game Wins']) {
      expect(screen.getByText(label).parentElement).toHaveTextContent(`${label}Under review`);
    }
    // The champion's record beside its title is the counted one too.
    expect(screen.getByText('1-1 · Competitive')).toBeInTheDocument();
  });

  it('shows the stored figures while the results are not there', async () => {
    fetchRecordBookSource.mockRejectedValue(new Error('no signal'));
    wrap(<SeasonAccordion season={season} />);

    expect(await screen.findByText(/led Spring with 2 match wins/)).toBeInTheDocument();
    expect(screen.queryByText('Under review')).not.toBeInTheDocument();
  });

  it('names no hidden team in Highlights or Season Awards', async () => {
    fetchRecordBookSource.mockRejectedValue(new Error('no signal'));
    fetchSeasonStatsForAccordion.mockResolvedValue([
      { ...rows[0], division_name: 'Hidden' },
      rows[1],
      rows[2],
    ]);
    wrap(<SeasonAccordion season={season} />);

    expect(await screen.findByText(/led Spring with 1 match win/)).toHaveTextContent('Team B');
    fireEvent.click(screen.getByRole('button', { name: /Full Season Recap/ }));
    const awards = within(await screen.findByLabelText('meta bar')).getAllByRole('listitem');
    expect(awards.map((team) => team.textContent)).toEqual(['Team B', 'Team C']);
  });

  it('gives the editor the rows as they are stored', () => {
    const { result } = renderHook(() => useSeasonAccordionViewModel(season, rows, book as never));
    expect(result.current.visibleTeams[0].match_wins).toBe(1);
    expect(rows[0].match_wins).toBe(2);
  });
});

describe('SeasonAccordion expanded paths', () => {
  // The first click on "Full Season Recap" remembers the season as open (session storage),
  // so a test must not inherit the previous test's open season.
  beforeEach(() => {
    sessionStorage.clear();
  });

  // 41px from 768px up used to fail the 44px touch size on a tablet.
  it('keeps the recap button 44px tall at every width, named for its season', () => {
    wrap(<SeasonAccordion season={season} />);
    const recap = screen.getByRole('button', { name: `Full Season Recap, ${season.name}` });
    expect(recap).toHaveClass('min-h-11');
    expect(recap.className).not.toMatch(/md:min-h-0/);
  });

  it('renders error state', async () => {
    fetchSeasonStatsForAccordion.mockRejectedValueOnce(new Error('boom'));
    wrap(<SeasonAccordion season={season} />);
    fireEvent.click(screen.getByText('Full Season Recap'));
    expect(
      await screen.findByText('Failed to load season data', {}, { timeout: 5000 })
    ).toBeInTheDocument();
  });

  it('renders active empty state', async () => {
    fetchSeasonStatsForAccordion.mockResolvedValueOnce([]);
    wrap(<SeasonAccordion season={{ ...season, is_active: true }} />);
    fireEvent.click(screen.getByText('Full Season Recap'));
    expect(await screen.findByText('Season in progress – check back later')).toBeInTheDocument();
  });

  it('says so when a past season has no standings rows', async () => {
    fetchSeasonStatsForAccordion.mockResolvedValueOnce([]);
    wrap(<SeasonAccordion season={season} />);
    fireEvent.click(screen.getByText('Full Season Recap'));
    expect(await screen.findByText(EMPTY_SEASON_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText('Failed to load season data')).not.toBeInTheDocument();
    expect(screen.queryByText('Season in progress – check back later')).not.toBeInTheDocument();
  });

  it('shows the error, not the empty message, when a past season fails to load', async () => {
    fetchSeasonStatsForAccordion.mockRejectedValueOnce(new Error('boom'));
    wrap(<SeasonAccordion season={season} />);
    fireEvent.click(screen.getByText('Full Season Recap'));
    expect(
      await screen.findByText('Failed to load season data', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_SEASON_MESSAGE)).not.toBeInTheDocument();
  });

  it('says so when a past season has only hidden divisions, and keeps the admin Edit button', async () => {
    fetchSeasonStatsForAccordion.mockResolvedValueOnce([makeRow('Hidden Alpha')]);
    wrap(<SeasonAccordion season={season} />);
    fireEvent.click(screen.getByText('Full Season Recap'));
    expect(await screen.findByText(EMPTY_SEASON_MESSAGE)).toBeInTheDocument();
    // The hidden teams still exist, so an admin must be able to move them.
    expect(screen.getByText('Edit Divisions')).toBeInTheDocument();
  });

  it('keeps its own text for an active season and does not show the empty message', async () => {
    fetchSeasonStatsForAccordion.mockResolvedValueOnce([]);
    wrap(<SeasonAccordion season={{ ...season, is_active: true }} />);
    fireEvent.click(screen.getByText('Full Season Recap'));
    expect(await screen.findByText('Season in progress – check back later')).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_SEASON_MESSAGE)).not.toBeInTheDocument();
  });

  it('shows the divisions, not the empty message, when a past season has standings', async () => {
    fetchSeasonStatsForAccordion.mockResolvedValueOnce([makeRow('Competitive')]);
    wrap(<SeasonAccordion season={season} />);
    fireEvent.click(screen.getByText('Full Season Recap'));
    expect(await screen.findByText('Competitive')).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_SEASON_MESSAGE)).not.toBeInTheDocument();
  });

  it('enters edit mode', async () => {
    fetchSeasonStatsForAccordion.mockResolvedValueOnce([
      {
        team_id: '2',
        division_name: 'Competitive',
        champion: false,
        team_name: 'B',
        match_wins: 1,
        match_losses: 1,
        game_wins: 2,
        game_losses: 2,
        power_score: 0.2,
        season_id: 's1',
        sos: null,
        runner_up: false,
        playoff_rank: null,
        team_logo_url: null,
        team_image_url: null,
      },
    ]);
    wrap(<SeasonAccordion season={season} />);
    fireEvent.click(await screen.findByText('Full Season Recap'));
    fireEvent.click(await screen.findByText('Edit Divisions'));
    expect(await screen.findByText('edit mode')).toBeInTheDocument();
  });
});

// The page keeps what is open in session storage, so Back from a team page lands on the same view.
describe('SeasonAccordion remembers what is open', () => {
  const STORAGE_KEY = 'history_open_state';
  const recap = () => screen.getByRole('button', { name: /full season recap/i });

  beforeEach(() => {
    sessionStorage.clear();
    fetchSeasonStatsForAccordion.mockReset();
    fetchSeasonStatsForAccordion.mockResolvedValue([makeRow('Competitive')]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts closed when nothing is remembered', () => {
    wrap(<SeasonAccordion season={season} />);

    expect(recap()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Competitive')).not.toBeInTheDocument();
  });

  it('opens a season this tab left open, on the first draw, with no click', async () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ 'season:s1': true }));

    wrap(<SeasonAccordion season={season} />);

    expect(recap()).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('Competitive')).toBeInTheDocument();
  });

  it('remembers a season opened by hand across a new visit to the page', async () => {
    const first = wrap(<SeasonAccordion season={season} />);
    fireEvent.click(recap());
    expect(recap()).toHaveAttribute('aria-expanded', 'true');
    first.unmount();

    wrap(<SeasonAccordion season={season} />);

    expect(recap()).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('Competitive')).toBeInTheDocument();
  });

  it('remembers a season closed again by hand', () => {
    const first = wrap(<SeasonAccordion season={season} />);
    fireEvent.click(recap());
    fireEvent.click(recap());
    first.unmount();

    wrap(<SeasonAccordion season={season} />);

    expect(recap()).toHaveAttribute('aria-expanded', 'false');
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({ 'season:s1': false });
  });

  it('keeps one memory per season', () => {
    const first = wrap(<SeasonAccordion season={season} />);
    fireEvent.click(recap());
    first.unmount();

    wrap(<SeasonAccordion season={{ ...season, id: 's2' }} />);

    expect(recap()).toHaveAttribute('aria-expanded', 'false');
  });

  it.each([
    ['holds text that is not JSON', () => sessionStorage.setItem(STORAGE_KEY, '{oops')],
    ['holds a value of the wrong kind', () => sessionStorage.setItem(STORAGE_KEY, '"s1"')],
    [
      'refuses every read and write',
      () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
          throw new Error('blocked');
        });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
          throw new Error('blocked');
        });
      },
    ],
  ])('starts closed and still opens by hand when storage %s', async (_label, breakStorage) => {
    breakStorage();

    wrap(<SeasonAccordion season={season} />);
    expect(recap()).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(recap());
    expect(recap()).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('Competitive')).toBeInTheDocument();
  });

  it('lays the divisions out in one column at every width', async () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ 'season:s1': true }));

    wrap(<SeasonAccordion season={season} />);

    // Three columns squeezed each table to about 280px at 1024px wide, so Power and SOS
    // went behind a sideways scroll. The grid stays a single column.
    const grid = (await screen.findByText('Competitive')).parentElement as HTMLElement;
    expect(grid).toHaveClass('grid', 'grid-cols-1');
    expect(grid.className).not.toMatch(/(^|\s)(sm:|md:|lg:|xl:|2xl:)grid-cols-/);
  });
});

// `/history#season-<id>`: the Standings, Schedule, Playoffs and Record Book links.
describe('SeasonAccordion opened by a link to its season', () => {
  const recap = (name = 'Spring') =>
    screen.getByRole('button', { name: `Full Season Recap, ${name}` });

  const BackButton = () => {
    const navigate = useNavigate();
    return (
      <button type="button" onClick={() => navigate(-1)}>
        go back
      </button>
    );
  };

  /** Two seasons, a Record Book style link to Spring on the same page, and Back. */
  const renderAt = (address: string) =>
    render(
      <MemoryRouter initialEntries={[address]}>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <SeasonAccordion season={season} />
          <SeasonAccordion season={{ ...season, id: 's2', name: 'Fall' }} />
          <Link to="/history#season-s1">to Spring</Link>
          <BackButton />
        </QueryClientProvider>
      </MemoryRouter>
    );

  beforeEach(() => {
    sessionStorage.clear();
    fetchSeasonStatsForAccordion.mockReset();
    fetchSeasonStatsForAccordion.mockResolvedValue([makeRow('Competitive')]);
  });

  it('opens on arrival, and leaves the other seasons closed', () => {
    renderAt('/history#season-s1');

    expect(recap()).toHaveAttribute('aria-expanded', 'true');
    expect(recap('Fall')).toHaveAttribute('aria-expanded', 'false');
  });

  it('stays closed after a reload of the link when the reader closed it', () => {
    const first = renderAt('/history#season-s1');
    fireEvent.click(recap());
    first.unmount();

    renderAt('/history#season-s1');

    expect(recap()).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens for a link on the same page, and again when the same link is pressed twice', () => {
    renderAt('/history');
    expect(recap()).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByText('to Spring'));
    expect(recap()).toHaveAttribute('aria-expanded', 'true');
    expect(recap('Fall')).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(recap());
    expect(recap()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByText('to Spring'));
    expect(recap()).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps what was left when Back returns to the season’s address', () => {
    renderAt('/history#season-s2');
    fireEvent.click(recap('Fall')); // closed by hand
    fireEvent.click(screen.getByText('to Spring'));

    fireEvent.click(screen.getByText('go back')); // to #season-s2

    expect(recap('Fall')).toHaveAttribute('aria-expanded', 'false');
    expect(recap()).toHaveAttribute('aria-expanded', 'true');
  });

  it('remembers a season a link opened after another season was linked', () => {
    const first = renderAt('/history#season-s2');
    fireEvent.click(screen.getByText('to Spring'));
    first.unmount(); // to a team page, then Back

    renderAt('/history#season-s1');

    expect(recap()).toHaveAttribute('aria-expanded', 'true');
    expect(recap('Fall')).toHaveAttribute('aria-expanded', 'true');
  });
});
