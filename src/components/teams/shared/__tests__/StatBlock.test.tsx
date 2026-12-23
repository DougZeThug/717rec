import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { StatBlock } from '../StatBlock';

describe('StatBlock', () => {
  it('shows the label, the value and the icon', () => {
    render(<StatBlock label="Win %" value="62.5%" icon={<svg data-testid="icon" />} />);

    expect(screen.getByText('Win %')).toBeInTheDocument();
    expect(screen.getByText('62.5%')).toBeInTheDocument();
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });

  // Caps are for section titles: a label above a number stays quiet.
  it('prints the label in sentence case in the muted grey', () => {
    render(<StatBlock label="Win %" value="62.5%" />);

    expect(screen.getByText('Win %')).toHaveClass('text-xs', 'text-muted-foreground');
    expect(screen.getByText('Win %')).not.toHaveClass('paper-caps');
    expect(screen.getByText('Win %')).not.toHaveClass('uppercase');
  });

  // A statistic uses same-width digits, so values line up across blocks.
  it('prints the value with tabular figures', () => {
    render(<StatBlock label="Win %" value="62.5%" />);

    expect(screen.getByText('62.5%')).toHaveClass('tabular-nums');
  });

  it('uses the default wash when no gradient is given', () => {
    const { container } = render(<StatBlock label="Win %" value="62.5%" />);

    expect(container.firstElementChild).toHaveClass(
      'bg-gradient-to-br',
      'from-white',
      'border-border'
    );
  });

  it('uses the gradient it is given', () => {
    const { container } = render(
      <StatBlock label="Win %" value="62.5%" gradient="bg-gradient-to-r from-muted to-card" />
    );

    expect(container.firstElementChild).toHaveClass('from-muted');
  });

  it('lays the label and value side by side when horizontal', () => {
    const { container } = render(
      <StatBlock
        label="Total Games"
        value={31}
        orientation="horizontal"
        icon={<svg data-testid="icon" />}
      />
    );

    expect(container.firstElementChild).toHaveClass('flex', 'justify-between');
    expect(screen.getByText('Total Games')).toHaveClass('text-muted-foreground');
    expect(screen.getByText('31')).toBeInTheDocument();
  });

  it('lays out horizontally with no icon', () => {
    render(<StatBlock label="Total Games" value={31} orientation="horizontal" />);

    expect(screen.getByText('Total Games')).toBeInTheDocument();
  });
});
