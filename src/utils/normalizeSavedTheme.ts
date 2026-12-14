/** The themes the app offers. next-themes saves the choice under this key. */
const OFFERED_THEMES = ['light', 'dark'];
const STORAGE_KEY = 'theme';

/**
 * Turns a saved theme the app no longer offers into `dark`, before the first render.
 *
 * The winter theme (`winter-frozen`) was retired. A phone that last used it
 * still has it saved, and next-themes puts the saved value on `<html>` as a
 * class with no `dark` class, so the page would paint in the light colours.
 * Dark is the app's default theme (`main.tsx`), and winter was a dark surface.
 */
export const normalizeSavedTheme = (): void => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null && !OFFERED_THEMES.includes(saved)) {
      localStorage.setItem(STORAGE_KEY, 'dark');
    }
  } catch {
    // Storage can be blocked (private mode, strict browser settings). next-themes
    // then cannot read a saved theme either, so it uses its default, dark.
  }
};
