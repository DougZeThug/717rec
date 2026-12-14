import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { StatBlock } from '../StatBlock';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

describe('StatBlock', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

  it('shows the label, the value and the icon', () => {
    render(<StatBlock label="Win %" value="62.5%" icon={<svg data-testid="icon" />} />);

    expect(screen.getByText('Win %')).toBeInTheDocument();
    expect(screen.getByText('62.5%')).toBeInTheDocument();
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });

  // The label prints as mono caps on the paper page (paper.css .paper-caps);
  // the class does nothing in winter, which keeps its own grey.
  it('prints the label as paper caps in the muted grey', () => {
    render(<StatBlock label="Win %" value="62.5%" />);

    expect(screen.getByText('Win %')).toHaveClass('paper-caps', 'text-muted-foreground');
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

  it('keeps the winter ice-glass look, label and value colours', () => {
    theme.isWinterTheme = true;
    const { container } = render(<StatBlock label="Win %" value="62.5%" />);

    expect(container.firstElementChild).toHaveClass('from-[hsl(222,30%,18%)]');
    expect(screen.getByText('Win %')).toHaveClass('text-[hsl(210,20%,65%)]');
    expect(screen.getByText('62.5%')).toHaveClass('text-[hsl(210,40%,96%)]');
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
    expect(screen.getByText('Total Games')).toHaveClass('paper-caps');
    expect(screen.getByText('31')).toBeInTheDocument();
  });

  it('lays out horizontally with no icon', () => {
    render(<StatBlock label="Total Games" value={31} orientation="horizontal" />);

    expect(screen.getByText('Total Games')).toBeInTheDocument();
  });
});
