import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Switch } from '../switch';

// jsdom does no styling, so these pin the classes.
const knob = () => document.querySelector('.paper-switch-thumb');

describe('Switch (paper)', () => {
  it('is a square ink slot: open paper when off, logo orange when on', () => {
    render(<Switch aria-label="Double header" />);

    const slot = screen.getByRole('switch', { name: 'Double header' });
    expect(slot).toHaveClass(
      'rounded-none',
      'border-2',
      'border-paper-ink',
      'data-[state=unchecked]:bg-transparent',
      'data-[state=checked]:bg-paper-orange',
      'dark:border-[rgb(244_241_234/0.6)]'
    );
    expect(slot).not.toHaveClass(
      'rounded-full',
      'border-transparent',
      'data-[state=checked]:bg-primary',
      'data-[state=unchecked]:bg-input'
    );
  });

  it('has a square ink knob with no shadow, cream when off in dark mode', () => {
    render(<Switch aria-label="Double header" defaultChecked />);

    expect(knob()).toHaveClass(
      'rounded-none',
      'shadow-none',
      'bg-paper-ink',
      'dark:data-[state=unchecked]:bg-paper-cream'
    );
    expect(knob()).not.toHaveClass('rounded-full', 'shadow-lg', 'bg-background');
  });
});
