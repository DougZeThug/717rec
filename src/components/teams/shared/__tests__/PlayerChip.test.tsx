import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PlayerChip } from '../PlayerChip';

describe('PlayerChip', () => {
  it('shows the name and initials', () => {
    render(<PlayerChip playerName="Jane Doe" />);

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('JD')).toBeInTheDocument();
  });

  it('does not grow on hover', () => {
    render(<PlayerChip playerName="Jane Doe" />);

    const chip = screen.getByText('Jane Doe').closest('.paper-player');
    expect(chip).not.toHaveClass('hover:scale-105');
    expect(chip).toHaveClass('transition-colors');
  });
});
