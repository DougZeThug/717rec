import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HistoryPageContent from '../HistoryPageContent';

const SEASONS = vi.hoisted(() => ({
  list: [] as Array<{
    id: string;
    name: string;
    is_active: boolean;
    playoffs_active?: boolean | null;
  }>,
}));

vi.mock('@/hooks/useSeasons', () => ({
  useHistoricalSeasons: () => ({
    data: SEASONS.list,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('../SeasonAccordion', () => ({
  default: ({ season }: { season: { name: string } }) => <article>{season.name}</article>,
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <HistoryPageContent />
    </MemoryRouter>
  );

const group = (title: string): HTMLElement => screen.getByRole('region', { name: title });

describe('HistoryPageContent season groups', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('keeps the season being played apart from the completed ones', () => {
    SEASONS.list = [
      { id: 's3', name: 'Winter 2027', is_active: true },
      { id: 's2', name: 'Fall 2026', is_active: false },
      { id: 's1', name: 'Summer 2 2026', is_active: false },
    ];
    renderPage();

    expect(
      within(group('Now playing'))
        .getAllByRole('article')
        .map((a) => a.textContent)
    ).toEqual(['Winter 2027']);
    expect(
      within(group('Completed seasons'))
        .getAllByRole('article')
        .map((a) => a.textContent)
    ).toEqual(['Fall 2026', 'Summer 2 2026']);
  });

  it('keeps a partly archived season with open playoffs under "Now playing"', () => {
    SEASONS.list = [
      { id: 's3', name: 'Winter 2027', is_active: false, playoffs_active: true },
      { id: 's2', name: 'Fall 2026', is_active: false, playoffs_active: false },
      { id: 's1', name: 'Summer 2 2026', is_active: false, playoffs_active: null },
    ];
    renderPage();

    expect(
      within(group('Now playing'))
        .getAllByRole('article')
        .map((a) => a.textContent)
    ).toEqual(['Winter 2027']);
    expect(
      within(group('Completed seasons'))
        .getAllByRole('article')
        .map((a) => a.textContent)
    ).toEqual(['Fall 2026', 'Summer 2 2026']);
  });

  it('shows no "Now playing" heading between seasons', () => {
    SEASONS.list = [{ id: 's2', name: 'Fall 2026', is_active: false }];
    renderPage();

    expect(screen.queryByRole('heading', { name: 'Now playing' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Completed seasons' })
    ).toBeInTheDocument();
  });

  it('puts the closed League Record Book above the seasons', () => {
    SEASONS.list = [{ id: 's2', name: 'Fall 2026', is_active: false }];
    renderPage();

    const book = screen.getByRole('button', { name: /league record book/i });
    const completed = screen.getByRole('heading', { name: 'Completed seasons' });
    expect(book).toHaveAttribute('aria-expanded', 'false');
    expect(book.compareDocumentPosition(completed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
