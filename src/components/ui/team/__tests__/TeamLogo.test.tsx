import { fireEvent, render, screen } from '@testing-library/react';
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
    expect(screen.getByText('Co')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass('size-8');
    expect(container.firstElementChild).not.toHaveClass('rounded-full');
  });

  it('uses the fallback text when the logo fails and one is given', () => {
    render(
      <TeamLogo
        imageUrl="https://example.test/broken.webp"
        teamName="Corn Stars"
        fallbackText="CS"
      />
    );

    fireEvent.error(screen.getByAltText('Corn Stars'));

    expect(screen.getByText('CS')).toBeInTheDocument();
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
