import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { HeroCard } from '@/types/heroCard';

import FlyerHeroCard from '../FlyerHeroCard';

const makeCard = (overrides: Partial<HeroCard> = {}): HeroCard => ({
  id: 'card-1',
  slug: 'summer-flyer',
  title: 'Summer Blind Draw',
  subtitle: null,
  body: null,
  cta_label: null,
  cta_url: null,
  background_color: 'bg-blue-900',
  text_color: 'text-white',
  accent_color: null,
  image_url: 'https://example.com/flyer.png',
  icon_name: null,
  is_visible: true,
  sort_order: 1,
  target_type: 'none',
  target_id: null,
  card_type: 'flyer',
  metadata: {},
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

describe('FlyerHeroCard', () => {
  it('draws nothing without a flyer image', () => {
    const { container } = render(<FlyerHeroCard card={makeCard({ image_url: null })} />);

    expect(container).toBeEmptyDOMElement();
  });

  // rounded-card is square on paper and 12px in winter (the old rounded-xl).
  it('shows the flyer with the card corners and no link', () => {
    render(<FlyerHeroCard card={makeCard()} />);

    const flyer = screen.getByRole('img', { name: 'Summer Blind Draw' });
    expect(flyer).toHaveClass('rounded-card');
    expect(flyer).not.toHaveClass('rounded-xl');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('names an untitled flyer "Event flyer"', () => {
    render(<FlyerHeroCard card={makeCard({ title: '' })} />);

    expect(screen.getByRole('img', { name: 'Event flyer' })).toBeInTheDocument();
  });

  it('links inside the site in the same tab', () => {
    render(<FlyerHeroCard card={makeCard({ cta_url: '/blind-draw' })} />);

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/blind-draw');
    expect(link).not.toHaveAttribute('target');
    expect(link).not.toHaveAttribute('rel');
  });

  it('opens an outside link in a new tab, safely', () => {
    render(<FlyerHeroCard card={makeCard({ cta_url: 'https://example.com/signup' })} />);

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
