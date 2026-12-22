import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { BusinessLogicError } from '@/types/errors';

import { CompactSectionErrorsHiddenContext } from '../compactSectionErrors';
import { SectionError } from '../SectionError';

describe('SectionError', () => {
  it('names what did not load and gives a safe reason, not the raw error text', () => {
    render(
      <SectionError
        title="Team of the Week"
        error={new Error('relation "x" missing')}
        onRetry={vi.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Team of the Week could not load');
    expect(screen.getByText('Something went wrong. Please try again.')).toBeInTheDocument();
    expect(screen.queryByText(/relation/)).not.toBeInTheDocument();
  });

  it('shows an authored reason from a typed error', () => {
    render(
      <SectionError
        title="Weekly recap"
        error={new BusinessLogicError('No games yet')}
        onRetry={vi.fn()}
      />
    );
    expect(screen.getByText('No games yet')).toBeInTheDocument();
  });

  it('retries only that section', () => {
    const onRetry = vi.fn();
    render(<SectionError title="Weekly recap" onRetry={onRetry} />);

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('leaves the second line out when the message is null', () => {
    render(
      <SectionError
        title="Standings"
        headline="Standings couldn’t load."
        message={null}
        error={new Error('x')}
        onRetry={vi.fn()}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/^Standings couldn’t load\.Try again$/u);
  });

  // A disabled button drops keyboard focus to the page. aria-disabled keeps it.
  it('keeps Try again focusable but inert while a retry is under way', () => {
    const onRetry = vi.fn();
    render(<SectionError title="Standings" onRetry={onRetry} retrying />);

    const button = screen.getByRole('button', { name: /try again/i });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(button.querySelector('svg')).toHaveClass('animate-spin');
    fireEvent.click(button);
    expect(onRetry).not.toHaveBeenCalled();
  });

  // At 320 px with large text the one-line "Try again" ran out of its button.
  // It may wrap and grow now, and keeps its 44 px touch target.
  it('lets Try again wrap and grow, with its touch target kept', () => {
    render(<SectionError title="Standings" onRetry={vi.fn()} />);

    const button = screen.getByRole('button', { name: /try again/i });
    expect(button).toHaveClass('whitespace-normal', 'h-auto', 'min-h-[44px]');
    expect(button).not.toHaveClass('whitespace-nowrap', 'h-9');
  });

  describe('compact (Home)', () => {
    it('is one quiet line with an inline Try again and no generic second line', () => {
      const onRetry = vi.fn();
      render(
        <SectionError compact title="Weekly recap" error={new Error('x')} onRetry={onRetry} />
      );

      expect(screen.getByRole('status')).toHaveTextContent(
        /^Weekly recap couldn’t load\.Try again$/u
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('steps aside while the page shows one notice for all', () => {
      render(
        <CompactSectionErrorsHiddenContext.Provider value>
          <SectionError compact title="Weekly recap" onRetry={vi.fn()} />
          <SectionError title="The score form" onRetry={vi.fn()} />
        </CompactSectionErrorsHiddenContext.Provider>
      );

      expect(screen.queryByText(/Weekly recap/)).not.toBeInTheDocument();
      // Only the compact lines step aside; a full card stays.
      expect(screen.getByRole('alert')).toHaveTextContent('The score form could not load');
    });
  });

  it('offers Close only when it can be dismissed', () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<SectionError title="The score form" onRetry={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();

    rerender(<SectionError title="The score form" onRetry={vi.fn()} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
