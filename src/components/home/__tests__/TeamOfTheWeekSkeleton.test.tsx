import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import TeamOfTheWeekSkeleton from '../TeamOfTheWeekSkeleton';

describe('TeamOfTheWeekSkeleton', () => {
  it('shows the card title while the team loads', () => {
    render(<TeamOfTheWeekSkeleton />);

    expect(screen.getByText('Team of the Week')).toBeInTheDocument();
  });

  // Paper (paper.css): the card drops its amber wash and the overlay is hidden.
  // Winter has no paper ground, so both stay there.
  it('marks its amber washes for the paper look', () => {
    const { container } = render(<TeamOfTheWeekSkeleton />);
    const card = container.firstElementChild as HTMLElement;

    expect(card).toHaveClass('paper-flat', 'bg-gradient-to-br');
    expect(card.firstElementChild).toHaveClass('paper-hide', 'bg-gradient-to-r');
  });
});
