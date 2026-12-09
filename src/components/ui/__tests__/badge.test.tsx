import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Badge } from '../badge';

describe('Badge paper hooks', () => {
  it('carries the paper-tag hook and names its variant', () => {
    render(<Badge variant="doubleHeader">Double</Badge>);
    const tag = screen.getByText('Double');
    expect(tag).toHaveClass('paper-tag');
    expect(tag).toHaveAttribute('data-variant', 'doubleHeader');
  });

  it('names the default variant when none is given', () => {
    render(<Badge>Win</Badge>);
    expect(screen.getByText('Win')).toHaveAttribute('data-variant', 'default');
  });
});
