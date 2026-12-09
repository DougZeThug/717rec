import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => state }));
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({
    toasts: [{ id: 't1', title: 'Saved', description: 'All good', open: true }],
  }),
}));

import { Toaster } from '../toaster';

describe('Toaster', () => {
  beforeEach(() => {
    state.isWinterTheme = false;
  });

  it('gives each toast the paper look outside the winter theme', () => {
    render(<Toaster />);

    expect(screen.getByText('Saved').closest('li')).toHaveClass('paper-toast');
  });

  it('keeps the old toast in the winter theme', () => {
    state.isWinterTheme = true;
    render(<Toaster />);

    expect(screen.getByText('Saved').closest('li')).not.toHaveClass('paper-toast');
  });
});
