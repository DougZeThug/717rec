import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TeamListSkeleton } from '../TeamListSkeleton';

describe('TeamListSkeleton', () => {
  it('draws three compact placeholder rows, each with a square logo and four figures, in list view', () => {
    const { container } = render(<TeamListSkeleton viewMode="list" />);

    // Team logos are square, never circles.
    expect(container.querySelectorAll('.aspect-square')).toHaveLength(3);
    expect(container.querySelectorAll('.rounded-full')).toHaveLength(0);
    expect(container.querySelectorAll('.grid-cols-2 > *')).toHaveLength(12);
    // Two rows side by side on a wide desktop, as in TeamList.
    expect(container.firstElementChild).toHaveClass('grid-cols-1', 'xl:grid-cols-2');
  });

  it('draws three placeholder cards as a grid in grid view', () => {
    const { container } = render(<TeamListSkeleton viewMode="grid" />);

    expect(container.querySelector('.grid-cols-1')).toBeInTheDocument();
    expect(container.querySelectorAll('.h-\\[220px\\]')).toHaveLength(3);
    expect(container.querySelectorAll('.aspect-square')).toHaveLength(0);
  });
});
