import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { __resetEntryMemoryForTests } from '@/hooks/useEntryState';
import type { HeadToHeadRecord } from '@/types/headToHead';

import HeadToHeadRecords from '../HeadToHeadRecords';

const mockUseHeadToHead = vi.fn();
const exportHeadToHeadToCSV = vi.fn();

vi.mock('@/hooks/useHeadToHead', () => ({
  useHeadToHead: (teamId: string) => mockUseHeadToHead(teamId),
}));
let mockIsMobile = false;
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockIsMobile }));
vi.mock('@/utils/exportUtils', () => ({
  exportHeadToHeadToCSV: (...args: unknown[]) => exportHeadToHeadToCSV(...args),
}));
vi.mock('../OpponentHistoryModal', () => ({
  OpponentHistoryModal: ({
    isOpen,
    onClose,
    teamName,
    opponentName,
    opener,
  }: {
    isOpen: boolean;
    onClose: () => void;
    teamName: string;
    opponentName: string;
    opener?: HTMLElement | null;
  }) =>
    isOpen ? (
      <div data-testid="history-modal" data-opener={opener?.id}>
        {teamName} vs {opponentName}
        <button type="button" onClick={onClose}>
          Close history
        </button>
      </div>
    ) : null,
}));

const makeRecord = (overrides: Partial<HeadToHeadRecord>): HeadToHeadRecord => ({
  team_id: 't1',
  opponent_id: 'opp-1',
  opponent_name: 'Opponent',
  matches_played: 4,
  wins: 3,
  losses: 1,
  game_wins: 7,
  game_losses: 3,
  win_pct: 75,
  last_met: { date: '2026-05-01T00:00:00.000Z' },
  ...overrides,
});

const records = [
  makeRecord({ opponent_id: 'opp-a', opponent_name: 'Aces', wins: 1, win_pct: 25 }),
  makeRecord({ opponent_id: 'opp-b', opponent_name: 'Bandits', wins: 5, win_pct: 90 }),
];

// teams.name has no unique constraint, so two different opponents can share one.
const sameNameRecords = [
  makeRecord({ opponent_id: 'opp-x', opponent_name: 'Twins', wins: 1 }),
  makeRecord({ opponent_id: 'opp-y', opponent_name: 'Twins', wins: 5 }),
];

// Out of order, and one name in lower case, so a sort by name has work to do.
const nameRecords = [
  makeRecord({ opponent_id: 'opp-c', opponent_name: 'Cobras', wins: 4 }),
  makeRecord({ opponent_id: 'opp-a', opponent_name: 'aces', wins: 2 }),
  makeRecord({ opponent_id: 'opp-b', opponent_name: 'Bandits', wins: 3 }),
];

/** The opponents in the order the table lists them. */
const tableOrder = () =>
  screen
    .getAllByRole('link', { name: /^View team details for / })
    .map((link) => link.getAttribute('aria-label')?.replace('View team details for ', ''));

const duplicateKeyWarnings = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.filter((args) => String(args[0]).includes('two children with the same key'));

describe('HeadToHeadRecords', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetEntryMemoryForTests();
    mockIsMobile = false;
    mockUseHeadToHead.mockReturnValue({ data: records, isLoading: false, error: null });
  });

  const renderRecords = () =>
    render(<HeadToHeadRecords teamId="t1" teamName="My Team" standalone />, {
      wrapper: MemoryRouter,
    });

  it('renders a row per opponent, sorted by wins descending by default', () => {
    renderRecords();
    const rows = screen.getAllByRole('row').slice(1); // skip header row
    expect(within(rows[0]).getByText('Bandits')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Aces')).toBeInTheDocument();
    // Wins in the theme green, losses in the theme text red.
    expect(within(rows[0]).getByText('5')).toHaveClass('text-success');
    expect(within(rows[0]).getByText('1')).toHaveClass('text-destructive-text');
  });

  it('filters opponents through the search box', async () => {
    const user = userEvent.setup();
    renderRecords();
    await user.type(screen.getByLabelText('Search opponents'), 'band');
    expect(screen.getByText('Bandits')).toBeInTheDocument();
    expect(screen.queryByText('Aces')).not.toBeInTheDocument();
  });

  it('opens the opponent history modal from View Details', async () => {
    const user = userEvent.setup();
    renderRecords();
    const rows = screen.getAllByRole('row').slice(1);
    await user.click(within(rows[0]).getByRole('button', { name: 'View Details' }));
    expect(screen.getByTestId('history-modal')).toHaveTextContent('My Team vs Bandits');
    // Names its row, so focus can come back to it from a page the log opened.
    expect(screen.getByTestId('history-modal')).toHaveAttribute(
      'data-opener',
      'h2h-opponent-opp-b'
    );
  });

  it('exports the filtered records to CSV', async () => {
    const user = userEvent.setup();
    renderRecords();
    await user.click(screen.getByRole('button', { name: /export/i }));
    expect(exportHeadToHeadToCSV).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ opponent_name: 'Bandits' })]),
      'My Team'
    );
  });

  it('shows the loading state', () => {
    mockUseHeadToHead.mockReturnValue({ data: undefined, isLoading: true, error: null });
    renderRecords();
    expect(screen.getByText('Loading records...')).toBeInTheDocument();
  });

  it('shows the empty state when there are no records', () => {
    mockUseHeadToHead.mockReturnValue({ data: [], isLoading: false, error: null });
    renderRecords();
    expect(screen.getByText('No head-to-head records yet')).toBeInTheDocument();
  });

  // A real link: it opens in a new tab too, and Back can find it again.
  it('links to the opponent by id', () => {
    renderRecords();

    // By id, not by name: team names are not unique and toTeamSlug is lossy, so
    // a name-built address can resolve to a different team than the one pressed.
    expect(screen.getByRole('link', { name: 'View team details for Bandits' })).toHaveAttribute(
      'href',
      '/teams/opp-b'
    );
  });

  describe('the search and the sort', () => {
    const renderPages = () => {
      const router = createMemoryRouter(
        [
          {
            path: '/teams/t1',
            element: <HeadToHeadRecords teamId="t1" teamName="My Team" standalone />,
          },
          { path: '/teams/:id', element: <h1>Opponent page</h1> },
        ],
        { initialEntries: ['/teams/t1'] }
      );
      render(<RouterProvider router={router} />);
      return router;
    };
    const search = () => screen.getByLabelText('Search opponents');

    it('are still there on Back, and a fresh visit starts without them', async () => {
      mockUseHeadToHead.mockReturnValue({ data: nameRecords, isLoading: false, error: null });
      const user = userEvent.setup();
      const router = renderPages();
      await user.type(search(), 'a');
      const byName = () => screen.getByRole('columnheader', { name: /Opponent/ });
      await user.click(within(byName()).getByRole('button'));
      const left = tableOrder();
      expect(left).toEqual(['Cobras', 'Bandits', 'aces']);

      await user.click(screen.getByRole('link', { name: 'View team details for Bandits' }));
      expect(screen.getByRole('heading', { name: 'Opponent page' })).toBeInTheDocument();
      await act(() => router.navigate(-1));

      expect(search()).toHaveValue('a');
      expect(byName()).toHaveAttribute('aria-sort', 'descending');
      expect(tableOrder()).toEqual(left);

      await act(() => router.navigate('/teams/opp-b'));
      await act(() => router.navigate('/teams/t1'));
      expect(search()).toHaveValue('');
      expect(byName()).toHaveAttribute('aria-sort', 'none');
    });
  });

  it('says which column it is sorted by, and only that one', async () => {
    const user = userEvent.setup();
    renderRecords();

    const winPct = screen.getByRole('columnheader', { name: /Win%/ });
    expect(winPct).toHaveAttribute('aria-sort', 'none');

    await user.click(within(winPct).getByRole('button'));

    expect(winPct).toHaveAttribute('aria-sort', 'descending');

    // Pressing the same column again flips the direction rather than resetting.
    await user.click(within(winPct).getByRole('button'));
    expect(winPct).toHaveAttribute('aria-sort', 'ascending');
    const otherSorts = screen
      .getAllByRole('columnheader')
      .filter((header) => header !== winPct)
      .map((header) => header.getAttribute('aria-sort'));
    // 'Last Played' and 'Action' are not sortable, so they carry no aria-sort.
    expect(otherSorts).toEqual(['none', 'none', 'none', 'none', null, null]);
  });

  it('shows the loading state before any record arrives', () => {
    mockUseHeadToHead.mockReturnValue({ data: undefined, isLoading: true, error: null });
    renderRecords();

    expect(screen.getByText('Loading records...')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('reports a load failure instead of an empty table, with a Try again that reads again', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    mockUseHeadToHead.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('nope'),
      refetch,
    });
    renderRecords();

    // The shared section error: an alert that names what did not load.
    expect(screen.getByRole('alert')).toHaveTextContent('Head-to-head records could not load');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('says so when a search matches no opponent', async () => {
    const user = userEvent.setup();
    renderRecords();

    await user.type(screen.getByRole('textbox', { name: 'Search opponents' }), 'nobody');

    expect(screen.getByText(/No opponents found matching/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('prints the month they last met, without a day', () => {
    renderRecords();
    // Midnight UTC on May 1 is still April 30 in the league.
    expect(within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5]).toHaveTextContent(
      /^April 2026$/
    );
  });

  it('prints the season when they last met in the playoffs', () => {
    mockUseHeadToHead.mockReturnValue({
      data: [makeRecord({ last_met: { playoffSeason: 'Fall 2026' } })],
      isLoading: false,
      error: null,
    });
    renderRecords();
    expect(screen.getByRole('cell', { name: 'Fall 2026 playoffs' })).toBeInTheDocument();
  });

  it('falls back to a dash when we do not know when they last met', () => {
    mockUseHeadToHead.mockReturnValue({
      data: [makeRecord({ opponent_name: 'Newcomers', last_met: null })],
      isLoading: false,
      error: null,
    });
    renderRecords();

    // The W-L cell also renders a '-' between the two numbers, so address the
    // Last Met cell by position rather than by text.
    const row = screen.getAllByRole('row')[1];
    const lastMet = within(row).getAllByRole('cell')[5];
    expect(lastMet).toHaveTextContent('-');
  });

  it('keeps one row per opponent when two opponents share a name', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockUseHeadToHead.mockReturnValue({ data: sameNameRecords, isLoading: false, error: null });
    renderRecords();

    // Keyed by name, React saw two rows with the same key and could reuse the
    // wrong one on a re-render. The id is unique, so the rows stay apart.
    expect(screen.getAllByRole('row').slice(1)).toHaveLength(2);
    expect(duplicateKeyWarnings(errorSpy)).toHaveLength(0);
    errorSpy.mockRestore();
  });

  it('closes the opponent history', async () => {
    const user = userEvent.setup();
    renderRecords();
    const rows = screen.getAllByRole('row').slice(1);
    await user.click(within(rows[0]).getByRole('button', { name: 'View Details' }));

    await user.click(screen.getByRole('button', { name: 'Close history' }));

    expect(screen.queryByTestId('history-modal')).not.toBeInTheDocument();
  });

  it("shows the opponent's logo, or their initials when they have none", () => {
    mockUseHeadToHead.mockReturnValue({
      data: [
        makeRecord({
          opponent_id: 'opp-l',
          opponent_name: 'Lions',
          opponent_image_url: 'https://example.test/lions.png',
        }),
        makeRecord({ opponent_id: 'opp-t', opponent_name: 'tiger kings', wins: 1 }),
      ],
      isLoading: false,
      error: null,
    });
    renderRecords();

    const lions = screen.getByRole('link', { name: 'View team details for Lions' });
    expect(lions.querySelector('img')).toHaveAttribute('src', 'https://example.test/lions.png');
    const tigers = screen.getByRole('link', { name: 'View team details for tiger kings' });
    // The same initials as every other team picture, not one letter.
    expect(within(tigers).getByText('TK')).toBeInTheDocument();
    expect(tigers.querySelector('img')).toBeNull();
  });

  it('gives no rivalry tag until a pair has played three times', () => {
    mockUseHeadToHead.mockReturnValue({
      data: [
        makeRecord({ opponent_id: 'opp-n', opponent_name: 'Newish', matches_played: 2 }),
        makeRecord({ opponent_id: 'opp-o', opponent_name: 'Oldies', win_pct: 10 }),
      ],
      isLoading: false,
      error: null,
    });
    renderRecords();

    const newish = screen.getByRole('link', { name: 'View team details for Newish' });
    expect(
      within(newish).queryByText(/^(Rival|Dominated|Favorite|Nemesis|Tough Matchup)$/)
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('link', { name: 'View team details for Oldies' })).getByText(
        'Nemesis'
      )
    ).toBeInTheDocument();
  });

  it('sorts by name without minding capital letters, and flips on each press', async () => {
    mockUseHeadToHead.mockReturnValue({ data: nameRecords, isLoading: false, error: null });
    const user = userEvent.setup();
    renderRecords();
    const opponent = screen.getByRole('columnheader', { name: /Opponent/ });

    // A new column starts high to low.
    await user.click(within(opponent).getByRole('button'));
    expect(opponent).toHaveAttribute('aria-sort', 'descending');
    expect(tableOrder()).toEqual(['Cobras', 'Bandits', 'aces']);

    await user.click(within(opponent).getByRole('button'));
    expect(opponent).toHaveAttribute('aria-sort', 'ascending');
    expect(tableOrder()).toEqual(['aces', 'Bandits', 'Cobras']);

    await user.click(within(opponent).getByRole('button'));
    expect(opponent).toHaveAttribute('aria-sort', 'descending');
    expect(tableOrder()).toEqual(['Cobras', 'Bandits', 'aces']);
  });

  describe('inside its section on the team page', () => {
    // The section renders inside a router on the real page, so the test does too.
    const renderSection = () =>
      render(
        <MemoryRouter>
          <HeadToHeadRecords teamId="t1" teamName="My Team" />
        </MemoryRouter>
      );

    it('starts closed and shows the records when opened', async () => {
      const user = userEvent.setup();
      renderSection();

      expect(screen.getByRole('heading', { name: 'Head-to-Head Records' })).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Head-to-Head Records/ }));

      expect(tableOrder()).toEqual(['Bandits', 'Aces']);
    });

    it('opens and closes the opponent history', async () => {
      const user = userEvent.setup();
      renderSection();
      await user.click(screen.getByRole('button', { name: /Head-to-Head Records/ }));

      const rows = screen.getAllByRole('row').slice(1);
      await user.click(within(rows[1]).getByRole('button', { name: 'View Details' }));
      expect(screen.getByTestId('history-modal')).toHaveTextContent('Aces');

      await user.click(screen.getByRole('button', { name: 'Close history' }));
      expect(screen.queryByTestId('history-modal')).not.toBeInTheDocument();
    });
  });

  describe('on a phone', () => {
    beforeAll(() => {
      // The sort control is a Radix Select, which captures the pointer and
      // scrolls its options. jsdom has neither.
      HTMLElement.prototype.setPointerCapture = vi.fn();
      HTMLElement.prototype.releasePointerCapture = vi.fn();
      HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
      HTMLElement.prototype.scrollIntoView = vi.fn();
    });

    beforeEach(() => {
      mockIsMobile = true;
    });

    it('sorts the cards from the sort control', async () => {
      mockUseHeadToHead.mockReturnValue({ data: nameRecords, isLoading: false, error: null });
      const user = userEvent.setup();
      renderRecords();
      const cardOrder = () =>
        screen.getAllByText(/^(aces|Bandits|Cobras)$/).map((name) => name.textContent);

      // Most wins first, by default.
      expect(cardOrder()).toEqual(['Cobras', 'Bandits', 'aces']);

      await user.click(screen.getByRole('combobox'));
      await user.click(await screen.findByRole('option', { name: 'Name A-Z' }));

      expect(screen.getByRole('combobox')).toHaveTextContent('Name A-Z');
      expect(cardOrder()).toEqual(['aces', 'Bandits', 'Cobras']);
    });

    it('shows cards instead of a table, and a sort control instead of headings', () => {
      renderRecords();

      // Card mode has no column headings to press, so the dropdown is the only
      // way to sort — see the note on it in HeadToHeadRecords.
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.getByRole('combobox')).toBeInTheDocument();
      expect(screen.getByText('Aces')).toBeInTheDocument();
      expect(screen.getByText('Bandits')).toBeInTheDocument();
    });

    it('opens the opponent history from a card', async () => {
      const user = userEvent.setup();
      renderRecords();

      await user.click(screen.getByRole('button', { name: /Bandits/ }));

      expect(await screen.findByTestId('history-modal')).toHaveTextContent('Bandits');
    });

    it('still filters by search', async () => {
      const user = userEvent.setup();
      renderRecords();

      await user.type(screen.getByRole('textbox', { name: 'Search opponents' }), 'Aces');

      expect(screen.getByText('Aces')).toBeInTheDocument();
      expect(screen.queryByText('Bandits')).not.toBeInTheDocument();
    });

    it('keeps one card per opponent when two opponents share a name', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      mockUseHeadToHead.mockReturnValue({ data: sameNameRecords, isLoading: false, error: null });
      renderRecords();

      // A card's logo hides itself on a load error by writing to the DOM, so a
      // card reused under a shared key could hide the other team's logo.
      expect(screen.getAllByText('Twins')).toHaveLength(2);
      expect(duplicateKeyWarnings(errorSpy)).toHaveLength(0);
      errorSpy.mockRestore();
    });
  });
});
