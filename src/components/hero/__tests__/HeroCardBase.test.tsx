import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import HeroCardBase from '../HeroCardBase';

describe('HeroCardBase', () => {
  it('renders a plain div shell without hover', () => {
    const { container } = render(
      <HeroCardBase defaultClassName="bg-card" className="extra">
        <span>Card body</span>
      </HeroCardBase>
    );
    const shell = container.firstElementChild as HTMLElement;
    expect(shell.tagName).toBe('DIV');
    expect(shell).toHaveClass('bg-card', 'extra');
    expect(shell).not.toHaveAttribute('tabindex');
    expect(screen.getByText('Card body')).toBeInTheDocument();
  });

  it('renders a section with padded content when asked', () => {
    const { container } = render(
      <HeroCardBase as="section" padded>
        <span>Padded body</span>
      </HeroCardBase>
    );
    const shell = container.firstElementChild as HTMLElement;
    expect(shell.tagName).toBe('SECTION');
    expect(screen.getByText('Padded body').parentElement).toHaveClass('p-4', 'md:p-6');
  });

  it('keeps the hover shell out of the Tab order', () => {
    const { container } = render(
      <HeroCardBase withHover>
        <span>Hover body</span>
      </HeroCardBase>
    );
    expect(container.firstElementChild).toHaveAttribute('tabindex', '-1');
  });
});
