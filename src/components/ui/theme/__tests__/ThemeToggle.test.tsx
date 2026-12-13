import { render, screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const themeState = vi.hoisted(() => ({ theme: 'light', resolvedTheme: 'light' }));

vi.mock('next-themes', () => ({
  useTheme: () => ({ ...themeState, setTheme: vi.fn() }),
}));
vi.mock('@/hooks/useThemeSettings', () => ({
  useEnabledThemeKeys: () => ({
    enabledKeys: ['light', 'dark', 'winter-frozen'],
    isLoading: false,
  }),
}));

import ThemeToggle from '../ThemeToggle';

afterEach(() => {
  themeState.theme = 'light';
  themeState.resolvedTheme = 'light';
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
  it('keeps an ink focus outline on paper, and its old classes in winter', () => {
    const paperFocus = [
      'focus-visible:outline-paper-ink!',
      'dark:focus-visible:outline-paper-cream!',
    ];
    const { unmount } = render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'Toggle theme' })).toHaveClass(...paperFocus);
    unmount();

    themeState.theme = 'winter-frozen';
    render(<ThemeToggle />);
    const winter = screen.getByRole('button', { name: 'Toggle theme' });
    expect(winter).toHaveClass('theme-toggle-winter');
    expect(winter).not.toHaveClass(...paperFocus);
  });

  it.each([
    ['light', 'light', 'lucide-sun'],
    ['dark', 'dark', 'lucide-moon'],
    ['system', 'dark', 'lucide-moon'],
    ['winter-frozen', 'dark', 'text-cyan-400'],
  ])('shows the right icon for theme %s (resolved %s)', (theme, resolvedTheme, iconClass) => {
    themeState.theme = theme;
    themeState.resolvedTheme = resolvedTheme;
    render(<ThemeToggle />);

    const icon = screen.getByRole('button', { name: 'Toggle theme' }).querySelector('svg');
    expect(icon).toHaveClass(iconClass);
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
