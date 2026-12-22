import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { TeamLogo } from '../TeamLogo';

vi.mock('@/utils/logger', () => ({ imageErrorLog: vi.fn() }));

describe('ui/team TeamLogo', () => {
  // Team logos are square images. A circle crop cut off their corners (Doug, 2026-12-17).
  it('draws the logo as a square, never a circle', () => {
    const { container } = render(
      <TeamLogo imageUrl="https://example.test/a.webp" teamName="Corn Stars" />
    );

    expect(container.firstElementChild).not.toHaveClass('rounded-full');
    expect(screen.getByAltText('Corn Stars')).toHaveClass('rounded-none', 'object-contain');
    expect(screen.getByAltText('Corn Stars')).not.toHaveClass('rounded-full');
  });

  // A failed image used to leave an empty box. It now shows the initials, as
  // the shared TeamLogo does, and the box stays square.
  it('shows the initials when the logo fails to load', () => {
    const { container } = render(
      <TeamLogo imageUrl="https://example.test/broken.webp" teamName="Corn Stars" size="sm" />
    );

    fireEvent.error(screen.getByAltText('Corn Stars'));

    expect(screen.queryByAltText('Corn Stars')).not.toBeInTheDocument();
    expect(screen.getByText('CS')).toBeInTheDocument();
    // Named like the image it stands in for.
    expect(screen.getByRole('img', { name: 'Corn Stars' })).toHaveTextContent('CS');
    expect(container.firstElementChild).toHaveClass('size-8');
    expect(container.firstElementChild).not.toHaveClass('rounded-full');
  });

  it('uses the fallback text when the logo fails and one is given', () => {
    render(
      <TeamLogo
        imageUrl="https://example.test/broken.webp"
        teamName="Corn Stars"
        fallbackText="★"
      />
    );

    fireEvent.error(screen.getByAltText('Corn Stars'));

    expect(screen.getByText('★')).toBeInTheDocument();
    expect(screen.queryByText('CS')).not.toBeInTheDocument();
  });

  it('shows the same initials with no logo as after a failed one', () => {
    render(<TeamLogo imageUrl={null} teamName="Rail Riders" />);

    expect(screen.getByRole('img', { name: 'Rail Riders' })).toHaveTextContent('RR');
    // The letters are not read out on top of the name.
    expect(screen.getByText('RR')).toHaveAttribute('aria-hidden', 'true');
  });

  it('names a clickable logo link by the team, not its initials', () => {
    render(
      <MemoryRouter>
        <TeamLogo imageUrl={null} teamName="Rail Riders" teamId="t-1" clickable />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Rail Riders' })).toHaveAttribute(
      'href',
      '/teams/rail-riders'
    );
  });

  // Beside the team name in the same link or button, the logo is not named
  // too, so a screen reader hears the name once.
  it('hides a decorative logo whole, picture or initials', () => {
    const { container, rerender } = render(
      <TeamLogo imageUrl="https://example.test/a.webp" teamName="Rail Riders" decorative />
    );

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    rerender(<TeamLogo imageUrl={null} teamName="Rail Riders" decorative />);

    expect(screen.getByText('RR')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('tries a new logo again after an earlier one failed', () => {
    const { rerender } = render(
      <TeamLogo imageUrl="https://example.test/broken.webp" teamName="Corn Stars" />
    );
    fireEvent.error(screen.getByAltText('Corn Stars'));

    rerender(<TeamLogo imageUrl="https://example.test/new.webp" teamName="Corn Stars" />);

    expect(screen.getByAltText('Corn Stars')).toHaveAttribute(
      'src',
      'https://example.test/new.webp'
    );
  });
});
