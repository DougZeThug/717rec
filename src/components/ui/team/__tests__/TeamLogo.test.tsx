import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TeamLogo } from '../TeamLogo';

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
});
