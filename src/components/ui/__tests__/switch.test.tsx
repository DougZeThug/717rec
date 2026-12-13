import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({ useSeasonalThemeBase: () => theme }));

import { Switch } from '../switch';

// jsdom does no styling, so these pin the classes.
const knob = () => document.querySelector('.paper-switch-thumb');

describe('Switch outside winter (paper)', () => {
  beforeEach(() => {
    theme.isWinterTheme = false;
  });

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

// The exact class lists the switch had before the paper look moved into it.
describe('Switch in winter keeps its old classes', () => {
  beforeEach(() => {
    theme.isWinterTheme = true;
  });

  it('slot and knob', () => {
    render(<Switch aria-label="Double header" />);

    expect(screen.getByRole('switch', { name: 'Double header' }).getAttribute('class')).toBe(
      'paper-switch hit-area-44 peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input'
    );
    expect(knob()?.getAttribute('class')).toBe(
      'paper-switch-thumb pointer-events-none block size-5 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0'
    );
  });
});
