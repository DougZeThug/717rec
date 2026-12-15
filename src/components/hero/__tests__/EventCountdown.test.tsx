import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import EventCountdown from '../EventCountdown';

describe('EventCountdown', () => {
  it('prints the countdown text in mono over a thin cream bar', () => {
    render(<EventCountdown text="Starts in 2h 10m" percent={40} />);

    expect(screen.getByText('Starts in 2h 10m').parentElement).toHaveClass(
      'flex',
      'text-xs',
      'paper-mono'
    );
    const bar = screen.getByRole('progressbar', { name: 'Event start countdown progress' });
    expect(bar).toHaveClass('h-1', 'rounded-none', 'bg-paper-cream/25', '[&>div]:bg-paper-cream');
    // The bar fills to the percent given.
    expect(bar.firstElementChild).toHaveStyle({ transform: 'translateX(-60%)' });
  });

  it('adds the caller classes to the wrapper', () => {
    const { container } = render(
      <EventCountdown text="Soon" percent={10} className="hidden md:block" />
    );

    expect(container.firstElementChild).toHaveClass('space-y-1', 'hidden', 'md:block');
  });
});
