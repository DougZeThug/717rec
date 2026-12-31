import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecordBook, StreakSeasonGame } from '@/utils/history/recordBook';
import { RECORD_BOOK_HREF } from '@/utils/historyLinks';

const mockUseRecordBook = vi.fn();
vi.mock('@/hooks/history/useRecordBook', () => ({
  useRecordBook: (enabled: boolean) => mockUseRecordBook(enabled),
}));

import RecordBookSection from '../RecordBookSection';

const team = (teamId: string, teamName: string, hasPage = true, logoUrl: string | null = null) => ({
  teamId,
  teamName,
  hasPage,
  logoUrl,
});

/** One listed match of a streak holder's season. */
const game = (
  matchId: string,
  opponentName: string,
  won: boolean,
  date: string | null,
  inRun: boolean
): StreakSeasonGame => ({ matchId, opponentName, won, date, playoff: date === null, inRun });

const BOOK: RecordBook = {
  titles: {
    value: 8,
    holders: [
      {
        ...team('t-cuzzo', "Cuzzo's Clinic", true, 'https://example.test/cuzzo.png'),
        firstSeasonName: 'Spring 2025',
        latestSeasonName: 'Fall 2026',
      },
    ],
  },
  careerWins: {
    value: 120,
    holders: [
      { ...team('t-a', 'Alpha'), losses: 30 },
      { ...team('t-gone', 'Unknown team', false), losses: 41 },
    ],
  },
  streak: {
    value: 14,
    holders: [
      {
        ...team('t-b', 'Bravo'),
        seasonId: 's-fall',
        seasonName: 'Fall 2026',
        part: 'both',
        games: [
          game('m1', 'Delta', false, '2026-09-03T23:00:00Z', false),
          game('m2', 'Echo', true, '2026-09-10T23:00:00Z', true),
          game('p1', 'Delta', true, null, true),
        ],
      },
      {
        ...team('t-c', 'Charlie'),
        seasonId: 's-spring',
        seasonName: 'Spring 2026',
        part: 'regular',
        games: [game('m9', 'Alpha', true, '2026-03-05T23:00:00Z', true)],
      },
    ],
  },
  powerScore: {
    value: 0.8749,
    holders: [
      {
        ...team('t-d', 'Delta'),
        seasonId: 's-sum',
        seasonName: 'Summer 1 2026',
        wins: 12,
        losses: 1,
      },
    ],
  },
  isTitlesInReview: false,
  isCareerWinsInReview: false,
  isPowerScoreInReview: false,
  coverage: {
    seasonCount: 10,
    firstSeasonName: 'Spring 2025',
    latestSeasonName: 'Fall 2026',
    streakFirstSeasonName: 'Spring 2025',
    completedSeasonCount: 10,
  },
};

const state = (overrides: Record<string, unknown> = {}) => ({
  book: BOOK,
  isLoading: false,
  isError: false,
  careerLoading: false,
  careerError: false,
  refetch: vi.fn(),
  ...overrides,
});

const renderSection = (address = '/history') =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <RecordBookSection />
    </MemoryRouter>
  );

// The book's body is a lazy chunk. On a cold CI worker it can load after the
// 1 s default, so give the first look more time.
const openBook = () => {
  fireEvent.click(screen.getByRole('button', { name: /league record book/i }));
  return screen.findByRole('heading', { name: 'Most championships' }, { timeout: 5000 });
};

/** The list item that holds one record, found by its title. */
const recordItem = (title: string): HTMLElement =>
  screen.getByRole('heading', { name: title }).closest('li') as HTMLElement;

describe('RecordBookSection', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockUseRecordBook.mockReturnValue(state());
  });

  it('starts closed and reads nothing until opened', () => {
    renderSection();

    const toggle = screen.getByRole('button', { name: /league record book/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).not.toHaveAttribute('aria-controls');
    expect(mockUseRecordBook).not.toHaveBeenCalled();
  });

  it('is open at its own address, until the reader closes it', async () => {
    const { unmount } = renderSection(RECORD_BOOK_HREF);
    const toggle = screen.getByRole('button', { name: /league record book/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('id', RECORD_BOOK_HREF.split('#')[1]);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    // Back, or a reload: the same address in the same tab.
    unmount();
    renderSection(RECORD_BOOK_HREF);
    expect(screen.getByRole('button', { name: /league record book/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  it('stays closed at the address of a season', () => {
    renderSection('/history#season-s-fall');
    expect(screen.getByRole('button', { name: /league record book/i })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  it('opens to all four records, and remembers being open for this tab', async () => {
    renderSection();
    await openBook();

    const toggle = screen.getByRole('button', { name: /league record book/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')).not.toBeNull();
    expect(mockUseRecordBook).toHaveBeenCalledWith(true);
    for (const title of [
      'Most championships',
      'Most career match wins',
      'Longest winning streak in one season',
      'Highest season Power Score',
    ]) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }
    expect(JSON.parse(sessionStorage.getItem('history_open_state') ?? '{}')).toEqual({
      'record-book': true,
    });
  });

  it('links each holder to the team page by id, with the value in words and the dates', async () => {
    renderSection();
    await openBook();

    const titles = within(recordItem('Most championships'));
    expect(titles.getByText('8 titles')).toBeInTheDocument();
    expect(titles.getByRole('link', { name: "Cuzzo's Clinic" })).toHaveAttribute(
      'href',
      '/teams/t-cuzzo'
    );
    expect(titles.getByText('Spring 2025 to Fall 2026')).toBeInTheDocument();
  });

  it('gives every holder one link to the place that prints the same figure', async () => {
    renderSection();
    await openBook();

    const href = (title: string, name: string) =>
      within(recordItem(title)).getByRole('link', { name }).getAttribute('href');

    // Titles and career wins: the team's Career section (titles, playoff history, record).
    expect(href('Most championships', "Cuzzo's Clinic playoff history")).toBe(
      '/teams/t-cuzzo#career'
    );
    expect(href('Most career match wins', 'Alpha career record')).toBe('/teams/t-a#career');
    // A team with no row has no page, so no link to check it there.
    expect(
      within(recordItem('Most career match wins')).queryByRole('link', {
        name: /Unknown team/,
      })
    ).toBeNull();
    // The streak: the holder's season, every match in order (opened in place).
    const streak = within(recordItem('Longest winning streak in one season'));
    expect(
      streak.getByRole('button', { name: 'See the season (3 matches), Bravo, Fall 2026' })
    ).toBeVisible();
    expect(
      streak.getByRole('button', { name: 'See the season (1 match), Charlie, Spring 2026' })
    ).toBeVisible();
    expect(streak.queryByRole('link', { name: /season recap|playoffs/ })).toBeNull();
    // The Power Score: that season's recap, which prints the same score.
    expect(href('Highest season Power Score', 'Summer 1 2026 season recap')).toBe(
      '/history#season-s-sum'
    );
  });

  it('shows a square mark beside the holder, hidden so the name is read once', async () => {
    renderSection();
    await openBook();

    const item = recordItem('Most championships');
    const mark = item.querySelector('img');
    expect(mark).not.toBeNull();
    expect(mark?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(mark?.className).not.toMatch(/rounded-full/);
    // Only the link carries the name: the mark adds no second "Cuzzo's Clinic".
    expect(within(item).queryByRole('img')).toBeNull();
    expect(within(item).getAllByText("Cuzzo's Clinic")).toHaveLength(1);
  });

  it('reads each record in order: kicker, value, holder, season or scope, evidence', async () => {
    renderSection();
    await openBook();

    const item = recordItem('Longest winning streak in one season');
    const parts = [
      within(item).getByRole('heading', { name: 'Longest winning streak in one season' }),
      within(item).getByText('14 straight wins'),
      within(item).getByRole('link', { name: 'Bravo' }),
      within(item).getByText('Fall 2026 · regular season into the playoffs'),
      within(item).getByRole('button', { name: 'See the season (3 matches), Bravo, Fall 2026' }),
    ];
    for (let index = 1; index < parts.length; index += 1) {
      expect(
        parts[index - 1].compareDocumentPosition(parts[index]) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
  });

  it('keeps the qualifiers on screen and the method in one closed panel at the foot', async () => {
    renderSection();
    await openBook();

    // Visible while the method panel is closed.
    expect(
      screen.getByText('Across 10 completed seasons: Spring 2025 to Fall 2026.')
    ).toBeVisible();
    expect(screen.getByText('Under current weights · completed seasons only')).toBeVisible();
    expect(screen.getByRole('heading', { name: /in one season/ })).toBeVisible();
    expect(screen.getByText('Summer 1 2026 · 12–1')).toBeVisible();

    const how = screen.getByRole('button', { name: 'How this is counted' });
    expect(how).toHaveAttribute('aria-expanded', 'false');
    const panel = document.getElementById(how.getAttribute('aria-controls') ?? '');
    expect(panel).not.toBeNull();
    expect(panel).not.toBeVisible();
    // The method is not in the reading path of a record.
    expect(recordItem('Longest winning streak in one season')).not.toHaveTextContent(
      /recorded time/
    );

    fireEvent.click(how);
    expect(how).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toBeVisible();
    const method = within(panel as HTMLElement);
    expect(method.getByText(/then the playoffs in bracket order/)).toBeInTheDocument();
    expect(
      method.getByText(/A tie or a bye does not count and does not end a run\./)
    ).toBeInTheDocument();
    expect(
      method.getByText(
        /When a win and a loss share one recorded time, their order is unknown, so the run breaks there\./
      )
    ).toBeInTheDocument();
    expect(
      method.getByText(/Saving new Power Score weights recalculates every season/)
    ).toBeInTheDocument();
    expect(
      method.getByText(/Check it in that season's recap \(the Season recap link\)\./)
    ).toBeInTheDocument();
    expect(
      method.getByText(/Every season, regular season and playoffs\. Hidden teams count\./)
    ).toBeInTheDocument();
    expect(
      method.getByText(/The same numbers as the team page's career record\./)
    ).toBeInTheDocument();
    expect(
      method.getByText(/Each title is listed in the team's Playoff History\./)
    ).toBeInTheDocument();
    expect(method.getByText(/From Spring 2025\./)).toBeInTheDocument();

    fireEvent.click(how);
    expect(how).toHaveAttribute('aria-expanded', 'false');
    expect(panel).not.toBeVisible();
  });

  it('counts the active season apart from the completed ones in the coverage line', async () => {
    mockUseRecordBook.mockReturnValue(
      state({
        book: {
          ...BOOK,
          coverage: { ...BOOK.coverage, seasonCount: 11, latestSeasonName: 'Winter 1 2027' },
        },
      })
    );
    renderSection();
    await openBook();

    expect(
      screen.getByText('Across 11 seasons, 10 completed: Spring 2025 to Winter 1 2027.')
    ).toBeInTheDocument();
  });

  it('shows every joint holder, and a team with no row as plain text', async () => {
    renderSection();
    await openBook();

    const wins = within(recordItem('Most career match wins'));
    expect(wins.getByRole('link', { name: 'Alpha' })).toHaveAttribute('href', '/teams/t-a');
    expect(wins.getByText('Unknown team').closest('a')).toBeNull();
    expect(wins.getByText('120–30 career')).toBeInTheDocument();
    expect(wins.getByText('120 wins')).toBeInTheDocument();

    const streak = within(recordItem('Longest winning streak in one season'));
    expect(streak.getByText('Fall 2026 · regular season into the playoffs')).toBeInTheDocument();
    expect(streak.getByText('Spring 2026 · regular season')).toBeInTheDocument();
  });

  // The proof of a streak: the holder's whole season in the order the record
  // counted it, the run in bold with an orange rule, and named for screen readers.
  it('opens the holder’s season in order, with the record run marked', async () => {
    renderSection();
    await openBook();

    const streak = within(recordItem('Longest winning streak in one season'));
    const button = streak.getByRole('button', {
      name: 'See the season (3 matches), Bravo, Fall 2026',
    });
    const list = document.getElementById(button.getAttribute('aria-controls') ?? '');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(list).not.toBeVisible();

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(list).toBeVisible();
    expect(streak.getByRole('list', { name: 'Bravo, Fall 2026, every match in order' })).toBe(list);
    const games = within(list as HTMLElement);
    const rows = games.getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      '09.03.26LLost vs Delta',
      '09.10.26WWon vs Echo, in the run',
      'PlayoffsWWon vs Delta, in the run',
    ]);
    expect(rows[0]).not.toHaveClass('font-semibold');
    expect(rows[1]).toHaveClass('font-semibold', 'border-primary');
    expect(rows[2]).toHaveClass('font-semibold', 'border-primary');

    fireEvent.click(button);
    expect(list).not.toBeVisible();
  });

  it('prints the stored Power Score x100 to one decimal, under current weights, with W-L', async () => {
    renderSection();
    await openBook();

    const power = within(recordItem('Highest season Power Score'));
    expect(power.getByText('87.5 Power Score')).toBeInTheDocument();
    expect(power.getByText('Under current weights · completed seasons only')).toBeInTheDocument();
    expect(power.getByText('Summer 1 2026 · 12–1')).toBeInTheDocument();
  });

  it('keeps three records on screen while career wins load or fail', async () => {
    mockUseRecordBook.mockReturnValue(state({ careerLoading: true }));
    const { unmount } = renderSection();
    await openBook();
    expect(
      within(recordItem('Most career match wins')).getByText(/Loading career wins/)
    ).toBeInTheDocument();
    unmount();

    const refetch = vi.fn();
    mockUseRecordBook.mockReturnValue(state({ careerError: true, refetch }));
    renderSection();
    const careers = within(recordItem('Most career match wins'));
    expect(careers.getByText('Career wins did not load.')).toBeInTheDocument();
    fireEvent.click(careers.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Highest season Power Score' })).toBeInTheDocument();
  });

  it('says the book is loading while its first read runs', async () => {
    mockUseRecordBook.mockReturnValue(state({ book: null, isLoading: true }));
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: /league record book/i }));

    expect(await screen.findByRole('status')).toHaveTextContent('Loading records...');
    expect(screen.queryByRole('heading', { name: 'Most championships' })).toBeNull();
  });

  it('uses the singular for one, and names a single title season once', async () => {
    mockUseRecordBook.mockReturnValue(
      state({
        book: {
          ...BOOK,
          titles: {
            value: 1,
            holders: [
              {
                ...team('t-cuzzo', "Cuzzo's Clinic"),
                firstSeasonName: 'Fall 2026',
                latestSeasonName: 'Fall 2026',
              },
            ],
          },
          careerWins: { value: 1, holders: [{ ...team('t-a', 'Alpha'), losses: 0 }] },
          streak: {
            value: 1,
            holders: [
              {
                ...team('t-b', 'Bravo'),
                seasonId: 's-fall',
                seasonName: 'Fall 2026',
                part: 'regular',
                games: [game('m1', 'Delta', true, '2026-09-03T23:00:00Z', true)],
              },
            ],
          },
          // A league with no season rows read: the coverage has no names.
          coverage: {
            ...BOOK.coverage,
            firstSeasonName: null,
            latestSeasonName: null,
            streakFirstSeasonName: null,
          },
        },
      })
    );
    renderSection();
    await openBook();

    const titles = within(recordItem('Most championships'));
    expect(titles.getByText('1 title')).toBeInTheDocument();
    expect(titles.getByText('Fall 2026')).toBeInTheDocument();
    expect(recordItem('Most championships')).not.toHaveTextContent(/null|undefined/);
    expect(screen.getByText('Across 10 completed seasons.')).toBeInTheDocument();
    expect(within(recordItem('Most career match wins')).getByText('1 win')).toBeInTheDocument();

    const streak = within(recordItem('Longest winning streak in one season'));
    expect(streak.getByText('1 straight win')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'How this is counted' }));
    expect(screen.getByText(/From the first season with results\.$/)).toBeInTheDocument();
  });

  it('shows a retry when the book itself fails', async () => {
    const refetch = vi.fn();
    mockUseRecordBook.mockReturnValue(state({ book: null, isError: true, refetch }));
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: /league record book/i }));

    expect(await screen.findByText('The record book did not load.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('names no Power Score while a corrected season could hold it', async () => {
    mockUseRecordBook.mockReturnValue(
      state({ book: { ...BOOK, powerScore: null, isPowerScoreInReview: true } })
    );
    renderSection();
    await openBook();

    expect(recordItem('Highest season Power Score')).toHaveTextContent(
      'Under review. A result changed after its season closed.'
    );
    expect(screen.queryByText('No completed season yet.')).not.toBeInTheDocument();
  });

  it('says so plainly when there is nothing to record yet', async () => {
    mockUseRecordBook.mockReturnValue(
      state({ book: { ...BOOK, titles: null, careerWins: null, streak: null, powerScore: null } })
    );
    renderSection();
    await openBook();

    expect(screen.getByText('No champion recorded yet.')).toBeInTheDocument();
    expect(screen.getByText('No match won yet.')).toBeInTheDocument();
    expect(screen.getByText('No match results yet.')).toBeInTheDocument();
    expect(screen.getByText('No completed season yet.')).toBeInTheDocument();
  });

  it('names no team for career wins while one that can have the most is under review', async () => {
    mockUseRecordBook.mockReturnValue(
      state({ book: { ...BOOK, careerWins: null, isCareerWinsInReview: true } })
    );
    renderSection();
    await openBook();

    const item = recordItem('Most career match wins');
    expect(item).toHaveTextContent('Under review');
    expect(item).not.toHaveTextContent('Alpha');
  });

  it.each([
    [4, '3 or 4 titles'],
    [5, '3 to 5 titles'],
  ])('says how many titles the leader can have (up to %i)', async (mostValue, text) => {
    const titles = { ...BOOK.titles, value: 3, mostValue };
    mockUseRecordBook.mockReturnValue(state({ book: { ...BOOK, titles } }));
    renderSection();
    await openBook();

    expect(recordItem('Most championships')).toHaveTextContent(text);
  });

  it('names no champion while a title in doubt could make another team lead', async () => {
    mockUseRecordBook.mockReturnValue(
      state({ book: { ...BOOK, titles: null, isTitlesInReview: true } })
    );
    renderSection();
    await openBook();

    expect(recordItem('Most championships')).toHaveTextContent('Under review');
  });
});
