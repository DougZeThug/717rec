import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

import AddDivisionButton from '../AddDivisionButton';

const renderButton = () =>
  render(<AddDivisionButton onAddDivision={vi.fn()} existingDivisions={[]} />);

// jsdom does no styling, so these pin the classes. paper.css kept the ink edge of an outline
// button on hover; the paper look in Button (button-variants.ts) does the same.
describe('AddDivisionButton', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

  it('keeps the ink edge on hover on paper', () => {
    renderButton();

    const add = screen.getByRole('button', { name: /add division/i });
    expect(add).toHaveClass('border-paper-ink', 'hover:bg-primary/5');
    expect(add).not.toHaveClass('hover:border-primary/50');
  });

  it('keeps its hover edge colour in winter', () => {
    theme.isWinterTheme = true;
    renderButton();

    expect(screen.getByRole('button', { name: /add division/i })).toHaveClass(
      'rounded-xl',
      'border-2',
      'border-dashed',
      'hover:border-primary/50',
      'hover:bg-primary/5'
    );
  });
});
