import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { toTeamSlug } from '@/utils/teamSlug';

import { TeamLogo } from '../TeamLogo';

describe('TeamLogo', () => {
  it('shows the team initials when there is no image', () => {
    render(<TeamLogo imageUrl={null} teamName="Corn Stars" />);

    expect(screen.getByText('CS')).toBeInTheDocument();
  });

  // Named like the image it stands in for, which has alt = the team name.
  it('names the initials by the team, and keeps the letters from being read out', () => {
    render(<TeamLogo imageUrl={null} teamName="Rail Riders" />);

    expect(screen.getByRole('img', { name: 'Rail Riders' })).toHaveTextContent('RR');
    expect(screen.getByText('RR')).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses the fallback text when one is given', () => {
    render(<TeamLogo imageUrl={null} teamName="Rail Riders" fallbackText="★" />);

    expect(screen.getByRole('img', { name: 'Rail Riders' })).toHaveTextContent('★');
    expect(screen.queryByText('RR')).not.toBeInTheDocument();
  });

  it('hides decorative initials whole', () => {
    const { container } = render(<TeamLogo imageUrl={null} teamName="Rail Riders" decorative />);

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.querySelector('[role="img"]')).toBeNull();
  });

  it('names a clickable logo link by the team, not its initials', () => {
    render(
      <MemoryRouter>
        <TeamLogo imageUrl={null} teamName="Rail Riders" teamId="t-1" clickable />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Rail Riders' })).toBeInTheDocument();
  });

  it('shows the image with the team name as its alt text', () => {
    render(<TeamLogo imageUrl="https://example.test/a.webp" teamName="Corn Stars" />);

    expect(screen.getByAltText('Corn Stars')).toHaveAttribute('src', 'https://example.test/a.webp');
  });

  it('shows the initials, not an empty box, when the image fails to load', () => {
    render(<TeamLogo imageUrl="https://example.test/broken.webp" teamName="Corn Stars" />);

    fireEvent.error(screen.getByAltText('Corn Stars'));

    expect(screen.queryByAltText('Corn Stars')).not.toBeInTheDocument();
    // The same initials as with no image, named the same way.
    expect(screen.getByRole('img', { name: 'Corn Stars' })).toHaveTextContent('CS');
  });

  // jsdom does no layout, so these pin the classes. The Update Logos preview is an 80px box, but
  // the only large size was 144px, so the preview showed just the middle 80px of the logo.
  it('can fill the box it sits in, instead of having a size of its own', () => {
    const { container } = render(
      <TeamLogo imageUrl="https://example.test/a.webp" teamName="Corn Stars" size="fill" />
    );

    expect(container.firstElementChild).toHaveClass('size-full', 'min-w-0', 'min-h-0');
    expect(container.firstElementChild).not.toHaveClass('size-36');
    expect(screen.getByAltText('Corn Stars')).toHaveClass('size-full');
  });

  it('fills the box for the initials too, not only for an image', () => {
    render(<TeamLogo imageUrl={null} teamName="Corn Stars" size="fill" />);

    expect(screen.getByText('CS').parentElement).toHaveClass('size-full', 'min-w-0');
  });

  // text-xs initials were a speck in the 64px masthead, the 144px team page
  // box and a Top Teams cell. They are now about a third of the box's side.
  it('sizes the initials to the box', () => {
    const expected = {
      xs: 'text-[9px]',
      sm: 'text-xs',
      md: 'text-sm',
      title: 'text-xl',
      lg: 'text-5xl',
      fill: 'text-[clamp(0.75rem,34cqw,4.5rem)]',
    } as const;
    const { rerender } = render(<TeamLogo imageUrl={null} teamName="Corn Stars" size="xs" />);
    for (const [size, textClass] of Object.entries(expected)) {
      rerender(
        <TeamLogo imageUrl={null} teamName="Corn Stars" size={size as keyof typeof expected} />
      );
      expect(screen.getByText('CS')).toHaveClass(textClass, 'font-semibold');
    }
    // A full-cell box has no size of its own: the letters follow its width.
    expect(screen.getByText('CS').parentElement).toHaveClass('@container');
  });

  it('lets the caller set the initials colour for its own ground', () => {
    const { container } = render(
      <TeamLogo imageUrl={null} teamName="Corn Stars" size="fill" className="text-paper-ink" />
    );
    expect(container.firstElementChild).toHaveClass('text-paper-ink');
    expect(container.firstElementChild).not.toHaveClass('text-muted-foreground');
  });

  it('keeps the large size at 144px for the screens that use it', () => {
    const { container } = render(<TeamLogo imageUrl={null} teamName="Corn Stars" size="lg" />);

    expect(container.firstElementChild).toHaveClass('size-36');
  });

  // Team logos are square images. A circle crop cut off their corners (Doug, 2026-12-17).
  it('draws the logo as a square, never a circle', () => {
    const { container } = render(
      <TeamLogo imageUrl="https://example.test/a.webp" teamName="Corn Stars" size="sm" />
    );

    expect(container.firstElementChild).not.toHaveClass('rounded-full');
    expect(screen.getByAltText('Corn Stars')).toHaveClass('rounded-none', 'object-contain');
    expect(screen.getByAltText('Corn Stars')).not.toHaveClass('rounded-full');
  });

  // Inside a link that already shows the team name, the logo would make a
  // screen reader say the name twice (and the link name not start with it).
  it('hides a decorative logo from screen readers', () => {
    const { container } = render(
      <TeamLogo imageUrl="https://example.test/a.webp" teamName="Corn Stars" decorative />
    );

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img', { name: 'Corn Stars' })).not.toBeInTheDocument();
  });

  it('leaves a normal logo visible to screen readers', () => {
    const { container } = render(<TeamLogo imageUrl={null} teamName="Corn Stars" />);

    expect(container.firstElementChild).not.toHaveAttribute('aria-hidden');
  });

  // The address uses the name slug, so an apostrophe or "&" in a name still opens the team page.
  it('links a clickable logo to the team page by its name slug', () => {
    const teamName = "Baggin' & Braggin'";
    render(
      <MemoryRouter>
        <TeamLogo
          imageUrl="https://example.test/a.webp"
          teamName={teamName}
          teamId="t-1"
          clickable
        />
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: teamName });
    expect(link).toHaveAttribute('href', `/teams/${toTeamSlug(teamName)}`);
    expect(link).toHaveAttribute('href', '/teams/baggin-braggin');
  });

  it('draws no link for a clickable logo without a team id', () => {
    render(
      <MemoryRouter>
        <TeamLogo imageUrl="https://example.test/a.webp" teamName="Corn Stars" clickable />
      </MemoryRouter>
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByAltText('Corn Stars')).toBeInTheDocument();
  });

  // Standings drew 51 logos at 32px from files of 300px and more (about
  // 1.2 MB). Storage logos now come as small copies, sized and kept in place.
  describe('small copies of Storage logos', () => {
    const STORAGE = 'https://abc.supabase.co/storage/v1/object/public/teams/t1/logo.webp';
    const SMALL =
      'https://abc.supabase.co/storage/v1/render/image/public/teams/t1/logo.webp?width=64&height=64&resize=contain';

    it('asks for a copy at twice the drawn size, and keeps its box with width and height', () => {
      render(<TeamLogo imageUrl={STORAGE} teamName="Corn Stars" size="sm" />);

      const img = screen.getByAltText('Corn Stars');
      expect(img).toHaveAttribute('src', SMALL);
      expect(img).toHaveAttribute('width', '32');
      expect(img).toHaveAttribute('height', '32');
      expect(img).toHaveAttribute('decoding', 'async');
    });

    // The home masthead draws the member's team at 64px beside its name.
    it('asks for a 128px copy for the 64px title size', () => {
      const { container } = render(
        <TeamLogo imageUrl={STORAGE} teamName="Corn Stars" size="title" />
      );

      const img = screen.getByAltText('Corn Stars');
      expect(img.getAttribute('src')).toContain('/render/image/');
      expect(img.getAttribute('src')).toContain('width=128&height=128');
      expect(img).toHaveAttribute('width', '64');
      expect(container.firstElementChild).toHaveClass('size-16');
    });

    it('falls back to the original file when the small copy fails, then to the initials', () => {
      render(<TeamLogo imageUrl={STORAGE} teamName="Corn Stars" size="sm" />);

      fireEvent.error(screen.getByAltText('Corn Stars'));
      expect(screen.getByAltText('Corn Stars')).toHaveAttribute('src', STORAGE);

      fireEvent.error(screen.getByAltText('Corn Stars'));
      expect(screen.queryByAltText('Corn Stars')).not.toBeInTheDocument();
      expect(screen.getByText('CS')).toBeInTheDocument();
    });

    it('gives a new logo a fresh try', () => {
      const { rerender } = render(<TeamLogo imageUrl={STORAGE} teamName="Corn Stars" size="sm" />);
      fireEvent.error(screen.getByAltText('Corn Stars'));
      fireEvent.error(screen.getByAltText('Corn Stars'));

      rerender(<TeamLogo imageUrl={`${STORAGE}?v=2`} teamName="Corn Stars" size="sm" />);
      expect(screen.getByAltText('Corn Stars').getAttribute('src')).toContain('/render/image/');
    });

    it('keeps the original file for the large and fill sizes', () => {
      render(<TeamLogo imageUrl={STORAGE} teamName="Corn Stars" size="lg" />);

      const img = screen.getByAltText('Corn Stars');
      expect(img).toHaveAttribute('src', STORAGE);
      expect(img).not.toHaveAttribute('width');
    });

    it('loads at once by default', () => {
      render(<TeamLogo imageUrl={STORAGE} teamName="Corn Stars" size="sm" />);
      expect(screen.getByAltText('Corn Stars')).toHaveAttribute('loading', 'eager');
    });

    // Standings fetched all 51 logos on a cold phone load: the browser's own
    // lazy loading counted the whole list as near.
    it('keeps a lazy logo as an empty square of its size until it is about a screen away', () => {
      let reportNear: (near: boolean) => void = () => undefined;
      let margin = '';
      const Real = globalThis.IntersectionObserver;
      globalThis.IntersectionObserver = class {
        constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          margin = options?.rootMargin ?? '';
          reportNear = (near) =>
            cb([{ isIntersecting: near } as IntersectionObserverEntry], this as never);
        }
        observe = vi.fn();
        disconnect = vi.fn();
      } as unknown as typeof IntersectionObserver;

      try {
        const { container } = render(
          <TeamLogo imageUrl={STORAGE} teamName="Corn Stars" size="sm" loading="lazy" />
        );
        expect(screen.queryByAltText('Corn Stars')).not.toBeInTheDocument();
        expect(screen.queryByText('CS')).not.toBeInTheDocument();
        expect(container.firstElementChild).toHaveClass('size-8');
        expect(margin).toBe('600px 0px');

        act(() => reportNear(true));
        expect(screen.getByAltText('Corn Stars')).toHaveAttribute('loading', 'lazy');
      } finally {
        globalThis.IntersectionObserver = Real;
      }
    });
  });
});
