import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ shouldApplyWinter: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ shouldApplyWinter: theme.shouldApplyWinter }),
  // Button reads this one.
  useSeasonalThemeBase: () => ({ isWinterTheme: theme.shouldApplyWinter }),
}));

import HeroSection from '../HeroSection';

describe('Home join buttons', () => {
  it('links to Join on phone and desktop without removing current links', () => {
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const links = screen.getAllByRole('link', { name: 'Join the League' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '/join');
    expect(screen.getByRole('link', { name: 'View Standings' })).toHaveAttribute('href', '/stats');
    expect(screen.getByRole('link', { name: 'See Schedule' })).toHaveAttribute('href', '/schedule');
  });
});

describe('Paper hero', () => {
  // jsdom does no layout, so this pins the class. The navbar above already pads
  // the notch, so the phone hero must not add the safe-area inset again.
  it('puts the phone hero first and adds no inline safe-area padding', () => {
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    // The phone hero comes first; md:hidden proves it is not the desktop hero.
    const hero = screen
      .getAllByRole('img', { name: '717REC cornhole league logo' })[0]
      .closest('section');
    expect(hero).toHaveClass('md:hidden', 'paper-ink');
    expect(hero).not.toHaveAttribute('style');
  });

  it('keeps one real h1 plus a level-1 heading on the phone, with no gradient', () => {
    const { container } = render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(2);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    for (const heading of headings) {
      expect(heading).toHaveTextContent("717Rec — Lancaster's Premier Cornhole League");
    }
    expect(container.querySelector('[class*="bg-gradient"], [class*="bg-linear"]')).toBeNull();
    expect(container.querySelectorAll('section.hero-winter')).toHaveLength(0);
  });

  it('frames the logo with hidden crop marks on phone and desktop', () => {
    const { container } = render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const marks = container.querySelectorAll('.paper-crop');
    expect(marks).toHaveLength(2);
    const [phone, desktop] = marks;
    expect(phone.closest('section')).toHaveClass('md:hidden');
    expect(desktop.closest('section')).toHaveClass('hidden', 'md:block');
    for (const mark of marks) {
      expect(mark.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(mark.children).toHaveLength(4);
      // The marks sit in the same frame as the logo they surround.
      expect(mark.closest('div.relative')?.querySelector('img')).not.toBeNull();
    }
  });

  // Doug, 2026-12-14: the tagline stays italic and has no full stop.
  it('shows the italic tagline with no full stop on phone and desktop', () => {
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const taglines = screen.getAllByText('Where Bags Fly and Beers Flow');
    expect(taglines).toHaveLength(2);
    for (const tagline of taglines) expect(tagline).toHaveClass('italic');
  });
});

describe('Paper quick links', () => {
  it('keeps the four phone quick links and their targets', () => {
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const nav = screen.getByRole('navigation', { name: 'Quick links' });
    expect(nav).toHaveClass('md:hidden');
    // The accessible names skip the decorative poster numbers.
    const links = within(nav)
      .getAllByRole('link')
      .map((a) => [a.getAttribute('href'), a.textContent]);
    expect(links).toEqual([
      ['/stats', '01Standings→'],
      ['/schedule', '02Full Schedule→'],
      ['/history', '03History→'],
      ['/teams', '04Teams→'],
    ]);
    for (const name of ['Standings', 'Full Schedule', 'History', 'Teams']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
  });
});

describe('Winter hero', () => {
  afterEach(() => {
    theme.shouldApplyWinter = false;
  });

  it('keeps one real h1 plus a level-1 heading on the phone card, in winter style', () => {
    theme.shouldApplyWinter = true;
    const { container } = render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(2);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    for (const heading of headings) {
      expect(heading).toHaveTextContent("717Rec — Lancaster's Premier Cornhole League");
    }
    expect(container.querySelectorAll('section.hero-winter')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'View Standings' })).toHaveAttribute('href', '/stats');
  });

  it('shows the same tagline as paper, italic and with no full stop', () => {
    theme.shouldApplyWinter = true;
    render(
      <MemoryRouter>
        <HeroSection />
      </MemoryRouter>
    );
    const taglines = screen.getAllByText('Where Bags Fly and Beers Flow');
    expect(taglines).toHaveLength(2);
    for (const tagline of taglines) expect(tagline).toHaveClass('italic');
  });
});
