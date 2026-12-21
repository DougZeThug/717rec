import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PlayoffBracket } from '@/types/playoffTypes';

const { mockUseSeasons, mockUseChampionFlags } = vi.hoisted(() => ({
  mockUseSeasons: vi.fn(),
  mockUseChampionFlags: vi.fn(),
}));

vi.mock('@/hooks/useSeasons', () => ({ useSeasons: () => mockUseSeasons() }));
// Stored division names are weight tiers; the rows show the public division.
vi.mock('@/hooks/useDivisions', () => ({
  useDivisions: () => ({
    divisions: [
      { name: 'cuspers', display_division: 'Intermediate' },
      { name: 'Competitive', display_division: 'Competitive' },
      { name: 'Recreational High', display_division: 'Recreational' },
    ],
  }),
}));
vi.mock('@/hooks/playoffs/useChampionFlags', () => ({
  useChampionFlags: () => mockUseChampionFlags(),
}));

import PlayoffArchive from '../PlayoffArchive';

const SEASONS = [
  { id: 's-spr', name: 'Spring 2026', start_date: '2026-03-01' },
  { id: 's-fall', name: 'Fall 2026', start_date: '2026-09-01' },
];

const BRACKETS: PlayoffBracket[] = [
  {
    id: 'b-int1',
    name: 'Intermediate 1 Fall 2026',
    division: 'cuspers',
    seasonId: 's-fall',
    state: 'completed',
    format: 'Double Elimination',
    uses_brackets_manager: true,
    wbChampion: { id: 't-cuzzo', name: "Cuzzo's Clinic", logoUrl: null },
  },
  {
    id: 'b-int2',
    name: 'Intermediate 2 Fall 2026',
    division: 'cuspers',
    seasonId: 's-fall',
    state: 'pending',
    format: 'Double Elimination',
    uses_brackets_manager: true,
  },
  {
    id: 'b-old',
    name: 'Competitive Spring 2026',
    division: 'Competitive',
    seasonId: 's-spr',
    state: 'completed',
    format: 'Double Elimination',
    uses_brackets_manager: false,
  },
  {
    id: 'b-rec',
    name: 'Recreational Fall 2026',
    division: 'Recreational High',
    seasonId: 's-fall',
    state: 'completed',
    format: 'Double Elimination',
    uses_brackets_manager: true,
  },
];

const renderArchive = (onViewBracket = vi.fn()) =>
  render(
    <MemoryRouter>
      <PlayoffArchive
        brackets={BRACKETS}
        inPlaySeasonIds={[]}
        isLoading={false}
        onViewBracket={onViewBracket}
      />
    </MemoryRouter>
  );

beforeEach(() => {
  mockUseSeasons.mockReturnValue({
    data: SEASONS,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  });
  mockUseChampionFlags.mockReturnValue({
    data: [{ teamId: 't-cuzzo', seasonId: 's-fall', runnerUp: false }],
  });
});

describe('PlayoffArchive', () => {
  it('groups the brackets under season headings, newest season first', () => {
    renderArchive();

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Fall 2026',
      'Spring 2026',
    ]);
  });

  it('makes each whole row one button, 44px tall, that opens its bracket', async () => {
    const onViewBracket = vi.fn();
    renderArchive(onViewBracket);

    const row = screen.getByRole('button', { name: /^Intermediate Intermediate 2 Fall 2026/ });
    expect(row).toHaveClass('min-h-11', 'w-full');
    expect(row).toHaveTextContent(/Intermediate 2 Fall 2026\s*Not finished/);
    await userEvent.click(row);

    expect(onViewBracket).toHaveBeenCalledWith('b-int2');
  });

  it('names the verified champion in the row, with the mark hidden so the name is read once', () => {
    renderArchive();

    // The name a screen reader hears: the mark (or its initials) is not in it.
    const row = screen.getByRole('button', {
      name: "Intermediate Intermediate 1 Fall 2026 Final Champion Cuzzo's Clinic View bracket",
    });
    expect(within(row).queryByRole('img')).toBeNull();
  });

  it('keeps every row, without champions, when the champion check fails', () => {
    mockUseChampionFlags.mockReturnValue({ data: undefined, isError: true });
    renderArchive();

    expect(
      screen.getByRole('button', { name: /^Intermediate Intermediate 1 Fall 2026/ })
    ).not.toHaveTextContent('Champion');
    expect(
      screen.getByRole('button', { name: /^Intermediate Intermediate 2 Fall 2026/ })
    ).toBeInTheDocument();
  });

  // Live Fall 2025: two "cuspers" brackets read as two identical "CUSPERS" rows.
  it('names rows by the public division, with the title only where two rows share it', () => {
    renderArchive();

    const fall = within(
      screen.getByRole('heading', { name: 'Fall 2026' }).closest('section') as HTMLElement
    );
    expect(fall.queryByText('cuspers')).toBeNull();
    expect(fall.getAllByText('Intermediate')).toHaveLength(2);
    expect(fall.getByText('Intermediate 1 Fall 2026')).toBeInTheDocument();
    expect(fall.getByText('Intermediate 2 Fall 2026')).toBeInTheDocument();

    // One bracket in its division: the division alone, no title under it.
    expect(fall.getByRole('button', { name: /^Recreational Final View bracket/ })).toBeVisible();
    expect(fall.queryByText('Recreational Fall 2026')).toBeNull();
    expect(screen.queryByText('Competitive Spring 2026')).toBeNull();
  });

  it('gives a legacy bracket no bracket to open, and points at the saved results', () => {
    renderArchive();

    const spring = screen.getByRole('heading', { name: 'Spring 2026' }).closest('section');
    const scope = within(spring as HTMLElement);
    expect(scope.queryByRole('button')).toBeNull();
    expect(scope.getByText('Old format')).toBeInTheDocument();
    // Straight to that season on the History page, not the top of it.
    expect(scope.getByRole('link', { name: 'Results in History' })).toHaveAttribute(
      'href',
      '/history#season-s-spr'
    );
  });

  it('says a finished season’s bracket record is incomplete, and links to its season', async () => {
    mockUseSeasons.mockReturnValue({
      data: SEASONS.map((season) => ({ ...season, is_archived: true })),
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    const onViewBracket = vi.fn();
    renderArchive(onViewBracket);

    const fall = within(
      screen.getByRole('heading', { name: 'Fall 2026' }).closest('section') as HTMLElement
    );
    // Intermediate 2 was never marked completed; Recreational stores no winner.
    expect(fall.getAllByText('Bracket record incomplete')).toHaveLength(2);
    for (const link of fall.getAllByRole('link', { name: 'Results in History' })) {
      expect(link).toHaveAttribute('href', '/history#season-s-fall');
    }
    // The verified row is still one button with its champion.
    expect(
      fall.getByRole('button', { name: /^Intermediate Intermediate 1 Fall 2026 Final Champion/ })
    ).toBeInTheDocument();

    // The bracket still opens, from its own button (a link cannot sit inside a button).
    const open = fall.getByRole('button', {
      name: 'View bracket, Intermediate, Intermediate 2 Fall 2026',
    });
    await userEvent.click(open);
    expect(onViewBracket).toHaveBeenCalledWith('b-int2');
  });

  it('says the champions did not load, and reads them again on Try again', async () => {
    const refetch = vi.fn(() => Promise.resolve());
    mockUseChampionFlags.mockReturnValue({ data: undefined, isError: true, error: null, refetch });
    renderArchive();

    expect(screen.getByRole('alert')).toHaveTextContent('The champions didn’t load.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('offers a retry instead of filing every bracket under an unknown season', () => {
    const refetch = vi.fn(() => Promise.resolve());
    mockUseSeasons.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('offline'),
      refetch,
    });
    renderArchive();

    expect(screen.queryByText('Season not recorded')).toBeNull();
    expect(screen.getByText('Seasons could not load')).toBeInTheDocument();
  });

  // The brackets are in, but without the season names every row would group wrong.
  it('shows two placeholders, and no rows, while the season list is still loading', () => {
    mockUseSeasons.mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
      refetch: vi.fn(() => Promise.resolve()),
    });
    const { container } = renderArchive();

    expect(container.querySelectorAll('.paper-skel')).toHaveLength(2);
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('reads the season list again when Try again is pressed', async () => {
    const refetch = vi.fn(() => Promise.resolve());
    mockUseSeasons.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('offline'),
      refetch,
    });
    renderArchive();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  // A second failure must not crash the page: the error card stays, ready for another try.
  it('keeps the error card, and throws nothing, when the retry fails too', async () => {
    const refetch = vi.fn(() => Promise.reject(new Error('still offline')));
    mockUseSeasons.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('offline'),
      refetch,
    });
    renderArchive();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(refetch).toHaveBeenCalledTimes(1);
    await expect(refetch.mock.results[0].value).rejects.toThrow('still offline');
    expect(screen.getByText('Seasons could not load')).toBeInTheDocument();
  });

  it('says so plainly when there is no bracket at all', () => {
    render(
      <MemoryRouter>
        <PlayoffArchive
          brackets={[]}
          inPlaySeasonIds={[]}
          isLoading={false}
          onViewBracket={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('No playoff brackets yet')).toBeInTheDocument();
  });
});
