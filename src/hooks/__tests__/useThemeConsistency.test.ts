import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const themeState = vi.hoisted(() => ({ theme: 'light', resolvedTheme: 'light' }));

vi.mock('next-themes', () => ({
  useTheme: () => ({ ...themeState, setTheme: vi.fn() }),
}));

import { useThemeConsistency } from '../useThemeConsistency';

afterEach(() => {
  themeState.theme = 'light';
  themeState.resolvedTheme = 'light';
});

describe('useThemeConsistency', () => {
  it.each([
    ['dark', true],
    ['light', false],
  ])('says isDark for %s is %s', (theme, isDark) => {
    themeState.theme = theme;
    themeState.resolvedTheme = theme;

    const { result } = renderHook(() => useThemeConsistency());

    expect(result.current.isDark).toBe(isDark);
    expect(result.current.currentTheme).toBe(theme);
  });
});
