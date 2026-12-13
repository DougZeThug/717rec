import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HeroCard } from '@/types/heroCard';

const mocks = vi.hoisted(() => ({
  fetchChampionTeams: vi.fn(),
  shouldApplyWinter: false,
}));

vi.mock('@/services/HeroCardService', () => ({
  HeroCardService: { fetchChampionTeams: mocks.fetchChampionTeams },
}));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ shouldApplyWinter: mocks.shouldApplyWinter }),
}));

// Embla needs browser APIs jsdom does not have; plain wrappers are enough here.
vi.mock('@/components/ui/carousel', () => ({
  Carousel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CarouselContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CarouselItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import ChampionsHeroCard from '../ChampionsHeroCard';

const makeCard = (champions: Record<string, string> | null): HeroCard =>
  ({
    id: 'card-1',
    title: '🏆 Season Champions',
    card_type: 'champions',
    metadata: champions ? { champions } : {},
  }) as unknown as HeroCard;

const renderCard = (card: HeroCard) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ChampionsHeroCard card={card} />
    </QueryClientProvider>
  );
};

describe('ChampionsHeroCard', () => {
  beforeEach(() => {
    mocks.fetchChampionTeams.mockReset();
    mocks.shouldApplyWinter = false;
  });

  it('shows a loading placeholder while the champion teams load', () => {
    mocks.fetchChampionTeams.mockImplementation(() => new Promise(() => undefined));
    const { container } = renderCard(makeCard({ Competitive: 't1' }));

    expect(container.querySelector('section.animate-pulse')).toBeInTheDocument();
    expect(screen.queryByText('Season Champions')).not.toBeInTheDocument();
  });

  it('says the champions could not load when the fetch fails', async () => {
    mocks.fetchChampionTeams.mockImplementation(() => Promise.reject(new Error('boom')));
    renderCard(makeCard({ Competitive: 't1' }));

    expect(await screen.findByText(/Champions - Error Loading/)).toBeInTheDocument();
    expect(
      screen.getByText('Unable to load champions. Please try again later.')
    ).toBeInTheDocument();
  });

  it('says the champions could not load when the card has no champions at all', () => {
    renderCard(makeCard(null));

    expect(screen.getByText(/Champions - Error Loading/)).toBeInTheDocument();
    expect(mocks.fetchChampionTeams).not.toHaveBeenCalled();
  });

  it('lists each champion under its division, strongest division first', async () => {
    mocks.fetchChampionTeams.mockImplementation(() =>
      Promise.resolve([
        { id: 't1', name: 'Bag Boys', image_url: null },
        { id: 't2', name: 'Hole Punchers', image_url: 'https://example.com/logo.png' },
        { id: 't3', name: 'Sandbaggers', image_url: null },
      ])
    );
    renderCard(makeCard({ Recreational: 't3', Competitive: 't1', Intermediate: 't2' }));

    expect(await screen.findByText('Season Champions')).toBeInTheDocument();
    // Each team shows in the phone carousel and in the desktop grid.
    expect(screen.getAllByText('Bag Boys')).toHaveLength(2);
    expect(screen.getAllByText('Hole Punchers')).toHaveLength(2);
    expect(screen.getAllByText('Sandbaggers')).toHaveLength(2);

    const divisions = screen
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(divisions).toEqual(['Competitive', 'Intermediate', 'Recreational']);
  });

  // whileTap makes framer-motion add tabindex=0 to its wrapper: a Tab stop with
  // nothing to do. The section and each champion card set -1 instead.
  it('keeps the section and the champion cards out of the Tab order', async () => {
    mocks.fetchChampionTeams.mockImplementation(() =>
      Promise.resolve([
        { id: 't1', name: 'Bag Boys', image_url: null },
        { id: 't2', name: 'Hole Punchers', image_url: null },
      ])
    );
    const { container } = renderCard(makeCard({ Competitive: 't1', Intermediate: 't2' }));

    const heading = await screen.findByText('Season Champions');

    expect(heading.closest('section')).toHaveAttribute('tabindex', '-1');
    // The phone carousel comes first in the DOM; its team name sits inside the card.
    expect(screen.getAllByText('Bag Boys')[0].closest('[tabindex]')).toHaveAttribute(
      'tabindex',
      '-1'
    );
    expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(0);
  });

  it('puts a division with an unfamiliar name after the three known ones', async () => {
    mocks.fetchChampionTeams.mockImplementation(() =>
      Promise.resolve([
        { id: 't1', name: 'Bag Boys', image_url: null },
        { id: 't2', name: 'Hole Punchers', image_url: null },
      ])
    );
    renderCard(makeCard({ 'Open Division': 't2', Competitive: 't1' }));

    expect(await screen.findByText('Season Champions')).toBeInTheDocument();
    const divisions = screen
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(divisions).toEqual(['Competitive', 'Open Division']);
  });

  it('skips a division whose team was not returned', async () => {
    mocks.fetchChampionTeams.mockImplementation(() =>
      Promise.resolve([{ id: 't1', name: 'Bag Boys', image_url: null }])
    );
    renderCard(makeCard({ Competitive: 't1', Intermediate: 'gone' }));

    expect(await screen.findByText('Season Champions')).toBeInTheDocument();
    expect(screen.queryByText('Intermediate')).not.toBeInTheDocument();
  });

  it('uses the winter colours on the loaded card when the winter theme is on', async () => {
    mocks.shouldApplyWinter = true;
    mocks.fetchChampionTeams.mockImplementation(() =>
      Promise.resolve([{ id: 't1', name: 'Bag Boys', image_url: null }])
    );
    renderCard(makeCard({ Competitive: 't1' }));

    expect(await screen.findByText('Season Champions')).toHaveClass('text-amber-50');
    expect(screen.getByText('Season Champions')).toHaveClass('font-bebas');
  });

  it('prints the title in the poster font on the paper navy block', async () => {
    mocks.fetchChampionTeams.mockImplementation(() =>
      Promise.resolve([{ id: 't1', name: 'Bag Boys', image_url: null }])
    );
    renderCard(makeCard({ Competitive: 't1' }));

    expect(await screen.findByText('Season Champions')).toHaveClass(
      'font-archivo',
      'font-black',
      'text-paper-cream',
      // Condensed black type closes up word gaps; this reopens them.
      '[word-spacing:0.08em]'
    );
  });

  // The phone card's division label was 11px, under the 12px floor for text a
  // reader needs.
  it('draws the division label on the phone card at 12px', async () => {
    mocks.fetchChampionTeams.mockImplementation(() =>
      Promise.resolve([{ id: 't1', name: 'Bag Boys', image_url: null }])
    );
    renderCard(makeCard({ Competitive: 't1' }));

    await screen.findByText('Season Champions');
    // The phone carousel's label is a <p>; the desktop grid's is an <h3>.
    const label = screen.getAllByText('Competitive').find((el) => el.tagName === 'P');
    expect(label).toHaveClass('text-xs');
    expect(label).not.toHaveClass('text-2xs');
  });

  // On the paper page the small labels print as mono caps (paper.css
  // .paper-caps); winter keeps its Bebas labels.
  it.each([
    [false, true],
    [true, false],
  ])('prints the division and Champion labels as paper caps (winter %s)', async (winter, caps) => {
    mocks.shouldApplyWinter = winter;
    mocks.fetchChampionTeams.mockImplementation(() =>
      Promise.resolve([{ id: 't1', name: 'Bag Boys', image_url: null }])
    );
    renderCard(makeCard({ Competitive: 't1' }));

    await screen.findByText('Season Champions');
    // The phone label is a <p>, the desktop label an <h3>; each card says Champion.
    const labels = [...screen.getAllByText('Competitive'), ...screen.getAllByText('Champion')];
    expect(labels.length).toBeGreaterThanOrEqual(3);
    for (const label of labels) {
      expect(label.classList.contains('paper-caps')).toBe(caps);
    }
  });
});
