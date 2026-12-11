import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ErrorDisplay } from '../error-display';

describe('ErrorDisplay (inline)', () => {
  it('renders nothing without an error', () => {
    const { container } = render(<ErrorDisplay error={null} onRetry={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the message and a Retry button that calls onRetry', () => {
    const onRetry = vi.fn();
    render(<ErrorDisplay error="Could not load records." onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load records.');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  // The inline alert has no fill, so Retry sits on the page colour. The
  // destructive-foreground text colour is near-white, so it almost vanishes on
  // the light page. jsdom does no colour, so this pins the class.
  it('gives Retry the readable red text colour', () => {
    render(<ErrorDisplay error="Could not load records." onRetry={vi.fn()} />);

    const retry = screen.getByRole('button', { name: /retry/i });
    expect(retry).toHaveClass('text-destructive-text');
    expect(retry).not.toHaveClass('text-destructive-foreground');
  });
});
