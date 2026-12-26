import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockUseTeamsQuery = vi.fn();

/**
 * The team query is mocked, the rankings hook is not.
 *
 * What is under test is whether this section reports a failure of the list it
 * depends on, and that folding lives inside useCareerRankings — so mocking the
 * rankings hook would assert nothing about it. Mocking one level down also
 * means the same setup drives the hook this section used to call and the one it
 * calls now, which is what makes these tests fail for the right reason.
 */
vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: (options: unknown) => mockUseTeamsQuery(options),
}));

// Mocked to keep the Supabase client out of this file. The section uses the
// table-only career read; it awaits the team list (below), then the totals.
const mockComputeTotals = vi.fn();
const mockComputeAllTeamsTotals = vi.fn();
vi.mock('@/services/career/computeAllTeamsTotals', () => ({
  computeAllTeamsTotals: (teams: unknown) => mockComputeAllTeamsTotals(teams),
  computeCareerTableTotals: async (teams: PromiseLike<unknown[]>) => {
    const list = await teams;
    return { teams: list, totals: await mockComputeTotals(list) };
  },
}));

// The table read awaits the full team list through the shared teams query.
// It answers with what the mocked useTeamsQuery shows, and never answers
// while that list is still loading.
let mockTeamListRead: () => Promise<unknown[]> = () => new Promise(() => undefined);
vi.mock('@/hooks/teams/fullTeamListQuery', () => ({
  fullTeamListQuery: () => ({
    queryKey: ['teams', { includeHidden: true }],
    queryFn: () => mockTeamListRead(),
  }),
}));

/** The team list arrived with these teams. */
const teamsListed = (data: unknown[]) => {
  mockUseTeamsQuery.mockReturnValue({ data, isLoading: false, error: null, refetch: vi.fn() });
  mockTeamListRead = () => Promise.resolve(data);
};

const mockIsMobile = vi.fn(() => false);
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockIsMobile() }));
vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));

import CareerRankingsSection from '../CareerRankingsSection';
import { linkedSortArrival } from '../linkedSortArrival';

// The rankings table links to team pages, so the subtree needs a router as
// well as a query client — the same two it has in the app.
const renderSection = (
  props: { defaultOpen?: boolean } = {},
  entry: string | { pathname: string; search?: string; key?: string } = '/stats'
) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <CareerRankingsSection {...props} />
      </QueryClientProvider>
    </MemoryRouter>
  );

const BackButton = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Go back
    </button>
  );
};

/** The team list failed, so the rankings query never gets to run. */
const teamsFailed = (refetch = vi.fn().mockResolvedValue({ error: new Error('still down') })) =>
  mockUseTeamsQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
    error: new Error('teams down'),
    refetch,
  });

/** The team list is still in flight, so the rankings query cannot run yet. */
const teamsLoading = () => {
  mockUseTeamsQuery.mockReturnValue({
    data: undefined,
    isLoading: true,
    error: null,
    refetch: vi.fn(),
  });
  mockTeamListRead = () => new Promise(() => undefined);
};

/** Career totals for one team, enough for the hook to build a ranking row. */
const totals = () => ({
  career_match_wins: 8,
  career_match_losses: 2,
  career_game_wins: 18,
  career_game_losses: 6,
  career_playoff_wins: 3,
  career_playoff_losses: 1,
  championships: 1,
  runner_ups: 0,
  career_sweep_rate: 0.4,
  career_clutch_win_pct: 0.6,
  career_clutch_game3s: 5,
  career_power_score: 71.25,
  career_sos: 0.52,
  playoff_finishes: [],
});

/**
 * Captures what the Export button would have downloaded. jsdom has no
 * object-URL support and no real download, so the blob handed to
 * `URL.createObjectURL` is the only place the finished CSV can be read.
 */
const captureDownloadedCsv = () => {
  const blobs: Blob[] = [];
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: (blob: Blob) => {
      blobs.push(blob);
      return 'blob:captured';
    },
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  return async () => await blobs[0].text();
};

beforeEach(() => {
  vi.clearAllMocks();
  // clearAllMocks drops call history but keeps implementations, so this has to
  // be set back by hand or the phone test below leaks into whatever runs next.
  mockIsMobile.mockReturnValue(false);
});

describe('CareerRankingsSection', () => {
  // The defect. The rankings query is disabled until the team list arrives, so
  // it cannot report the team fetch's own failure: the section used to render
  // an ordinary collapsed card hiding "No career statistics available."
  it('reports a failed team list instead of an empty league', () => {
    teamsFailed();

    renderSection();

    expect(screen.getByRole('alert')).toHaveTextContent(/career statistics/i);
    // The ordinary card is gone, so there is nothing left to expand into the
    // empty-state message.
    expect(
      screen.queryByRole('button', { name: /expand career statistics/i })
    ).not.toBeInTheDocument();
  });

  it('offers a way out, not just a message', () => {
    teamsFailed();

    renderSection();

    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('retries the team list, which is the fetch that actually failed', async () => {
    const refetchTeams = vi.fn().mockResolvedValue({ error: new Error('still down') });
    teamsFailed(refetchTeams);

    renderSection();
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(refetchTeams).toHaveBeenCalled();
  });

  // A disabled query is pending but not fetching, so the rankings `isLoading`
  // stayed false for the whole time the team list was in flight — and anyone
  // who expanded the section in that window was told there was nothing to show.
  it('shows the spinner, not the no-data message, while the team list is still arriving', async () => {
    teamsLoading();

    renderSection();
    await userEvent.click(screen.getByRole('button', { name: /expand career statistics/i }));

    expect(screen.getByRole('status')).toHaveTextContent('Loading career stats...');
    expect(screen.queryByText('No career statistics available.')).not.toBeInTheDocument();
  });

  // Off-season the card opens at once. A short spinner that grew into 51 rows
  // moved the page; the first rows are held at their real height instead.
  it('holds eight rows of the real height while loading, not a short spinner', () => {
    teamsLoading();

    renderSection({ defaultOpen: true });

    const status = screen.getByRole('status');
    const rows = status.querySelectorAll('.h-14, .h-\\[65px\\]');
    expect(rows).toHaveLength(8);
  });

  /**
   * The Division column of the CSV reads `divisionName` off the ranking row.
   * That field lives on useCareerRankings, which four of its five consumers
   * never touch — and the export's own parameter type declares it optional, so
   * dropping it from the row raises no type error anywhere. Nothing else would
   * notice; this walks the whole path, hook to file, so something does.
   */
  it('carries each team division through to the exported CSV', async () => {
    teamsListed([{ id: 't1', name: 'Baggers', divisionName: 'Premier' }]);
    mockComputeTotals.mockResolvedValue(new Map([['t1', totals()]]));

    const readCsv = captureDownloadedCsv();
    renderSection();

    await userEvent.click(screen.getByRole('button', { name: /expand career statistics/i }));
    const exportButton = await screen.findByRole('button', { name: /export/i });
    // Drawn 32px tall; hit-area-44 makes the tap area 44px.
    expect(exportButton).toHaveClass('hit-area-44');
    await userEvent.click(exportButton);

    const [header, row] = (await readCsv()).split('\n');
    expect(header.split(',')[2]).toBe('Division');
    expect(row.split(',')[2]).toBe('Premier');
  });

  /**
   * The counterpart to the tests above.
   *
   * "No career statistics available." is the line this bug showed at the wrong
   * moment, so three of those assert it is absent. None of them showed it is
   * still there when the league genuinely has no history — so deleting the
   * branch outright would have left every one of them green. This is the case
   * the message exists for.
   */
  it('still says so when the league really has no history', async () => {
    teamsListed([]);
    mockComputeTotals.mockResolvedValue(new Map());

    renderSection();
    await userEvent.click(screen.getByRole('button', { name: /expand career statistics/i }));

    expect(await screen.findByText('No career statistics available.')).toBeInTheDocument();
    expect(screen.queryByText(/^All-time/)).not.toBeInTheDocument();
  });

  /**
   * The hook skips a team it has no computed totals for, with a warning.
   *
   * That branch cannot be reached from useCareerRankings' own test file, which
   * mocks useQuery wholesale so the query function never runs — deliberately,
   * to keep the Supabase client out of it. Here the query client is real, so
   * the function does run and the skip is reachable.
   */
  it('leaves out a team it has no career totals for, rather than showing zeroes', async () => {
    teamsListed([
      { id: 't1', name: 'Baggers', divisionName: 'Premier' },
      { id: 't2', name: 'Ghosts', divisionName: 'Premier' },
    ]);
    // Totals came back for one of the two.
    mockComputeTotals.mockResolvedValue(new Map([['t1', totals()]]));

    renderSection();
    await userEvent.click(screen.getByRole('button', { name: /expand career statistics/i }));

    expect(await screen.findByText('Baggers')).toBeInTheDocument();
    expect(screen.queryByText('Ghosts')).not.toBeInTheDocument();
    // The line counts the rows on screen, not the team list.
    expect(screen.getByText('All-time · 1 team, past teams included')).toBeInTheDocument();
  });

  it('says over the rows how many teams are in it, past (Hidden) teams too', async () => {
    teamsListed([
      { id: 't1', name: 'Baggers', divisionName: 'Premier' },
      { id: 't2', name: 'Old Timers', divisionName: 'Hidden' },
    ]);
    mockComputeTotals.mockResolvedValue(
      new Map([
        ['t1', totals()],
        ['t2', totals()],
      ])
    );

    renderSection();
    expect(screen.queryByText(/^All-time/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /expand career statistics/i }));

    expect(await screen.findByText('All-time · 2 teams, past teams included')).toBeInTheDocument();
    expect(screen.getByText('Old Timers')).toBeInTheDocument();
  });

  // The career read covers every season's matches. A closed card shows none of
  // it, so Standings does not pay for it until someone opens the card.
  it('reads career totals only once the card is opened', async () => {
    teamsListed([{ id: 't1', name: 'Baggers', divisionName: 'Premier' }]);
    mockComputeTotals.mockResolvedValue(new Map([['t1', totals()]]));

    renderSection();
    expect(mockComputeTotals).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /expand career statistics/i }));

    expect(await screen.findByText('Baggers')).toBeInTheDocument();
    expect(mockComputeTotals).toHaveBeenCalledTimes(1);
    // The table-only read, not the full one behind the report cards.
    expect(mockComputeAllTeamsTotals).not.toHaveBeenCalled();
  });

  // Off-season the card opens by itself, so the read starts at once.
  it('reads career totals straight away when the card starts open', async () => {
    teamsListed([{ id: 't1', name: 'Baggers', divisionName: 'Premier' }]);
    mockComputeTotals.mockResolvedValue(new Map([['t1', totals()]]));

    renderSection({ defaultOpen: true });

    expect(await screen.findByText('Baggers')).toBeInTheDocument();
    expect(mockComputeTotals).toHaveBeenCalledTimes(1);
  });

  // The generic subtitle line was cut on every screen size. The heading stays.
  const SUBTITLE = 'Historical performance across all seasons and playoffs';

  it('shows the heading without a subtitle on a wide screen', () => {
    teamsLoading();

    renderSection();

    // h2: a section of the Standings page (h1), like the cards above it.
    expect(
      screen.getByRole('heading', { level: 2, name: 'Career Statistics' })
    ).toBeInTheDocument();
    expect(screen.queryByText(SUBTITLE)).not.toBeInTheDocument();
  });

  it('shows the heading without a subtitle on a phone', () => {
    mockIsMobile.mockReturnValue(true);
    teamsLoading();

    renderSection();

    expect(screen.getByText('Career Statistics')).toBeInTheDocument();
    expect(screen.queryByText(SUBTITLE)).not.toBeInTheDocument();
  });

  // The career number is another formula than the standings', so its help is its own.
  it('explains the career score beside the heading, without opening the card', async () => {
    teamsListed([]);

    renderSection();
    await userEvent.click(screen.getByRole('button', { name: 'What is Career Power Score?' }));

    expect(await screen.findByText(/covers every season/)).toBeInTheDocument();
    expect(screen.getByLabelText('Expand career statistics')).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });
});

describe('CareerRankingsSection from a link with a career sort', () => {
  const scrollIntoView = vi.fn();
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    linkedSortArrival.isUsed = false;
    teamsListed([{ id: 'a', name: '3 Amigos', image_url: null, logo_url: null }]);
    mockComputeTotals.mockResolvedValue(new Map([['a', totals()]]));
  });

  it('opens the card, goes down to it once the rows are in, and sorts by the column', async () => {
    renderSection({}, '/stats?csort=careerSos');

    expect(await screen.findByText('3 Amigos')).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('columnheader', { name: /SOS/ })).toHaveAttribute(
      'aria-sort',
      'descending'
    );
  });

  // Back puts the reader where they were, so the card must not move the page.
  it('opens the card and leaves the scroll alone on the way back from a team page', async () => {
    renderSection({}, { pathname: '/stats', search: '?csort=careerSos', key: 'abc' });

    expect(await screen.findByText('3 Amigos')).toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  // The page a visit starts on keeps the key 'default' when Back returns to it.
  it('goes down to the card once, not again on Back to the first page', async () => {
    render(
      <MemoryRouter initialEntries={['/stats?csort=careerSos']}>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <Routes>
            <Route
              path="/stats"
              element={
                <>
                  <Link to="/other">Leave</Link>
                  <CareerRankingsSection />
                </>
              }
            />
            <Route path="/other" element={<BackButton />} />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText('3 Amigos')).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('link', { name: 'Leave' }));
    expect(screen.queryByText('3 Amigos')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go back' }));

    expect(await screen.findByText('3 Amigos')).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('stays closed on a plain address', () => {
    renderSection();

    expect(screen.getByRole('button', { name: 'Expand career statistics' })).toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
