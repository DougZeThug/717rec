import { afterEach, describe, expect, it, vi } from 'vitest';

import { normalizeSavedTheme } from '../normalizeSavedTheme';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('normalizeSavedTheme', () => {
  // A phone that last used the retired winter theme must open dark, not in the
  // light colours next-themes would paint for an unknown class.
  it.each(['winter-frozen', 'system', 'something-else'])('turns a saved %s into dark', (saved) => {
    localStorage.setItem('theme', saved);

    normalizeSavedTheme();

    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it.each(['light', 'dark'])('keeps a saved %s', (saved) => {
    localStorage.setItem('theme', saved);

    normalizeSavedTheme();

    expect(localStorage.getItem('theme')).toBe(saved);
  });

  // No saved theme: next-themes uses its default (dark), so nothing is written.
  it('writes nothing when no theme is saved', () => {
    normalizeSavedTheme();

    expect(localStorage.getItem('theme')).toBeNull();
  });

  // Blocked storage must not stop the app from starting.
  it('does not throw when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => normalizeSavedTheme()).not.toThrow();
  });
});
