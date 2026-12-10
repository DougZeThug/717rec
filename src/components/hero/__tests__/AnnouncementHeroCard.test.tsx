import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AnnouncementHeroCard from '@/components/hero/AnnouncementHeroCard';
import { HeroCard } from '@/types/heroCard';

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
      <div {...props}>{children}</div>
    ),
  },
  m: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
      <div {...props}>{children}</div>
    ),
  },
}));

const theme = vi.hoisted(() => ({ winter: false }));
vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ shouldApplyWinter: theme.winter }),
  useSeasonalThemeBase: () => ({ isWinterTheme: theme.winter }),
}));

describe('AnnouncementHeroCard', () => {
  const baseCard: HeroCard = {
    id: '1',
    slug: 'spring-finals',
    title: 'Spring Finals',
    subtitle: 'Join us this weekend',
    body: null,
    cta_label: null,
    cta_url: null,
    accent_color: null,
    image_url: null,
    card_type: 'announcement',
    icon_name: 'Trophy',
    text_color: 'text-white',
    background_color: 'bg-blue-500',
    is_visible: true,
    sort_order: 1,
    target_type: 'none',
    target_id: null,
    metadata: {},
    created_at: '',
    updated_at: '',
  };

  // Every test starts outside winter, even when a winter test fails part-way.
  afterEach(() => {
    theme.winter = false;
  });

  it('prints a cream paper notice, not the saved preset, outside winter', () => {
    const { container } = render(<AnnouncementHeroCard card={baseCard} />);
    const shell = container.querySelector('.bg-paper-cream');
    expect(shell).toHaveClass('border-t-4', 'border-t-paper-orange');
    expect(shell).not.toHaveClass('bg-blue-500');
    expect(container.querySelector('.bg-gradient-to-br')).toBeNull();
  });

  it('keeps the winter look and its glow in winter', () => {
    theme.winter = true;
    const { container } = render(<AnnouncementHeroCard card={baseCard} />);
    expect(container.querySelector('.winter-card-full')).not.toBeNull();
    expect(container.querySelector('.bg-paper-cream')).toBeNull();
    expect(container.querySelector('.bg-gradient-to-br')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Spring Finals' })).toHaveClass('font-bebas');
  });

  it('renders internal CTA route links and visible text', () => {
    render(
      <MemoryRouter>
        <AnnouncementHeroCard card={{ ...baseCard, cta_url: '/playoffs' }} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Spring Finals' })).toBeInTheDocument();
    expect(screen.getByText('Join us this weekend')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/playoffs');
  });

  it('renders external CTA and opens in a new tab', () => {
    render(
      <MemoryRouter>
        <AnnouncementHeroCard card={{ ...baseCard, cta_url: 'https://example.com/finals' }} />
      </MemoryRouter>
    );

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', 'https://example.com/finals');
    expect(link).toHaveAttribute('target', '_blank');
  });

  // whileTap makes framer-motion add tabindex=0 to the wrapper: a Tab stop with
  // nothing to do. -1 stops that, and the real link keeps its own stop.
  it('keeps the motion wrapper out of the Tab order and the link in it', () => {
    render(
      <MemoryRouter>
        <AnnouncementHeroCard card={{ ...baseCard, cta_url: '/playoffs' }} />
      </MemoryRouter>
    );

    const link = screen.getByRole('link');

    expect(link.firstElementChild).toHaveAttribute('tabindex', '-1');
    expect(link).not.toHaveAttribute('tabindex');
  });

  it('matches snapshot without CTA link', () => {
    const { asFragment } = render(
      <MemoryRouter>
        <AnnouncementHeroCard card={baseCard} />
      </MemoryRouter>
    );

    expect(asFragment()).toMatchSnapshot();
  });
});
