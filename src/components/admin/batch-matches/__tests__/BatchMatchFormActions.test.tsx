import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import BatchMatchFormActions from '../BatchMatchFormActions';

const renderActions = () =>
  render(<BatchMatchFormActions onAutoAssign={vi.fn()} onAddMatch={vi.fn()} onSubmit={vi.fn()} />);

// jsdom does no styling, so these pin the classes. paper.css kept the primary button still
// when pressed; the paper look in Button (button-variants.ts) does the same.
describe('BatchMatchFormActions', () => {
  it('keeps Create Matches still when pressed on paper', () => {
    renderActions();

    const create = screen.getByRole('button', { name: /create matches/i });
    expect(create).toHaveClass('bg-paper-orange', 'shadow-[3px_3px_0_var(--color-paper-ink)]');
    expect(create).not.toHaveClass('active:scale-[0.98]', 'shadow-xs');
  });
});
