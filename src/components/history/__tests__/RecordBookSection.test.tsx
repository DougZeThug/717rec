import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecordBook } from '@/utils/history/recordBook';

const mockUseRecordBook = vi.fn();
vi.mock('@/hooks/history/useRecordBook', () => ({
  useRecordBook: (enabled: boolean) => mockUseRecordBook(enabled),
}));

import RecordBookSection from '../RecordBookSection';

const team = (teamId: string, teamName: string, hasPage = true) => ({ teamId, teamName, hasPage });

const BOOK: RecordBook = {
  titles: {
    value: 8,
    holders: [
      {
        ...team('t-cuzzo', "Cuzzo's Clinic"),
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
      { ...team('t-b', 'Bravo'), seasonId: 's-fall', seasonName: 'Fall 2026', part: 'both' },
      {
        ...team('t-c', 'Charlie'),
        seasonId: 's-spring',
        seasonName: 'Spring 2026',
        part: 'regular',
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

const renderSection = () =>
  render(
    <MemoryRouter>
      <RecordBookSection />
    </MemoryRouter>
  );

const openBook = () => {
  fireEvent.click(screen.getByRole('button', { name: /league record book/i }));
  return screen.findByRole('heading', { name: 'Most championships' });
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

  it('links each holder to the team page by id, with the value, dates and scope', async () => {
    renderSection();
    await openBook();

    const titles = within(recordItem('Most championships'));
    expect(titles.getByText('8')).toBeInTheDocument();
    expect(titles.getByRole('link', { name: "Cuzzo's Clinic" })).toHaveAttribute(
      'href',
      '/teams/t-cuzzo'
    );
    expect(titles.getByText(/· Spring 2025 to Fall 2026/u)).toBeInTheDocument();
    expect(
      titles.getByText(/Each title is listed in the team's Playoff History/)
    ).toBeInTheDocument();
  });

  it('shows every joint holder, and a team with no row as plain text', async () => {
    renderSection();
    await openBook();

    const wins = within(recordItem('Most career match wins'));
    expect(wins.getByRole('link', { name: 'Alpha' })).toHaveAttribute('href', '/teams/t-a');
    expect(wins.getByText('Unknown team').closest('a')).toBeNull();
    expect(wins.getByText(/120–30 career/u)).toBeInTheDocument();
    expect(wins.getByText(/Hidden teams count/)).toBeInTheDocument();

    const streak = within(recordItem('Longest winning streak in one season'));
    expect(streak.getByText(/Fall 2026, regular season into the playoffs/)).toBeInTheDocument();
    expect(streak.getByRole('link', { name: 'Fall 2026 playoffs' })).toHaveAttribute(
      'href',
      '/playoffs?season=s-fall'
    );
    // The scope line says how a win and a loss at one recorded time count.
    expect(
      streak.getByText(
        /When a win and a loss share one recorded time, their order is unknown, so the run breaks there\./
      )
    ).toBeInTheDocument();
    // A run in the regular season only has no playoffs link.
    expect(streak.getByText(/Spring 2026, regular season$/)).toBeInTheDocument();
    expect(streak.queryByRole('link', { name: 'Spring 2026 playoffs' })).toBeNull();
  });

  it('prints the stored Power Score x100 to one decimal, under current weights, with W-L', async () => {
    renderSection();
    await openBook();

    const power = within(recordItem('Highest season Power Score'));
    expect(power.getByText('87.5')).toBeInTheDocument();
    expect(power.getByText('under current weights')).toBeInTheDocument();
    expect(power.getByText(/Summer 1 2026, 12–1/u)).toBeInTheDocument();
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
    expect(titles.getByText('title')).toBeInTheDocument();
    expect(titles.getByText(/^· Fall 2026$/u)).toBeInTheDocument();
    expect(recordItem('Most championships')).not.toHaveTextContent(/null|undefined/);
    expect(within(recordItem('Most career match wins')).getByText('win')).toBeInTheDocument();

    const streak = within(recordItem('Longest winning streak in one season'));
    expect(streak.getByText('win in a row')).toBeInTheDocument();
    expect(streak.getByText(/From the first season with results\.$/)).toBeInTheDocument();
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
});
