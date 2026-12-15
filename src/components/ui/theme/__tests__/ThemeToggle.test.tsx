import { fireEvent, render, screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const themeState = vi.hoisted(() => ({ theme: 'light', resolvedTheme: 'light' }));
const setTheme = vi.hoisted(() => vi.fn());

vi.mock('next-themes', () => ({
  useTheme: () => ({ ...themeState, setTheme }),
}));

import ThemeToggle from '../ThemeToggle';

afterEach(() => {
  themeState.theme = 'light';
  themeState.resolvedTheme = 'light';
  localStorage.clear();
});

describe('ThemeToggle', () => {
  it('is a button named Toggle theme', () => {
    render(<ThemeToggle />);

    expect(screen.getByRole('button', { name: 'Toggle theme' })).toBeInTheDocument();
  });

  // jsdom does no layout, so this pins the class. The header passes size="sm", which made the
  // button 42px wide; every button in this app is at least 44px to tap.
  it('is at least 44px wide even at the small size', () => {
    // `default` size, so this pins the component's own class and not the small Button size's.
    render(<ThemeToggle size="default" />);

    expect(screen.getByRole('button', { name: 'Toggle theme' })).toHaveClass('min-w-[44px]');
  });

  // In the paper top bar, paper.css draws an orange focus outline on buttons. The toggle keeps
  // the ink one it had before the paper button look moved into Button (button-variants.ts).
  it('keeps an ink focus outline on paper', () => {
    render(<ThemeToggle />);

    expect(screen.getByRole('button', { name: 'Toggle theme' })).toHaveClass(
      'focus-visible:outline-paper-ink!',
      'dark:focus-visible:outline-paper-cream!'
    );
  });

  it.each([
    ['light', 'light', 'lucide-sun'],
    ['dark', 'dark', 'lucide-moon'],
    ['system', 'dark', 'lucide-moon'],
  ])('shows the right icon for theme %s (resolved %s)', (theme, resolvedTheme, iconClass) => {
    themeState.theme = theme;
    themeState.resolvedTheme = resolvedTheme;
    render(<ThemeToggle />);

    const icon = screen.getByRole('button', { name: 'Toggle theme' }).querySelector('svg');
    expect(icon).toHaveClass(iconClass);
  });

  // Only light and dark are offered. Any other theme starts the cycle at light.
  it.each([
    ['light', 'dark'],
    ['dark', 'light'],
    ['winter-frozen', 'light'],
  ])('goes from %s to %s on a press, and saves it', (theme, next) => {
    themeState.theme = theme;
    render(<ThemeToggle />);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle theme' }));

    expect(setTheme).toHaveBeenCalledWith(next);
    expect(localStorage.getItem('theme')).toBe(next);
  });

  // The app renders only in the browser and next-themes knows the theme before the
  // first render, so the button is there in the first commit, with no blank frame.
  it('is on the page in the very first render', () => {
    const seenInFirstCommit: boolean[] = [];
    const Probe = () => {
      useLayoutEffect(() => {
        seenInFirstCommit.push(Boolean(document.querySelector('[aria-label="Toggle theme"]')));
      }, []);
      return null;
    };

    render(
      <>
        <ThemeToggle />
        <Probe />
      </>
    );

    expect(seenInFirstCommit).toEqual([true]);
  });
});
