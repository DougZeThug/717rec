/**
 * Design tokens for the exported recap graphics.
 *
 * These are LITERAL values, deliberately not `hsl(var(--…))` from
 * src/styles/theme.css.
 *
 * The graphics are rendered in an admin's browser and captured to a PNG. If
 * they read theme variables, the same Publish button would produce a different
 * image depending on that admin's operating-system dark mode and on the month —
 * this app ships a seasonal winter theme that overrides --primary. A published
 * league graphic has to look the same whoever made it and whenever.
 *
 * Colours are the paper look's literal values (`--color-paper-*` in src/index.css).
 */

export const RECAP_GRAPHIC_WIDTH = 1080;
export const RECAP_GRAPHIC_HEIGHT = 1350;

export const recapColors = {
  /** Paper ground, the whole image. Same cream as the app's paper look. */
  ground: '#F4F1EA',
  /** Ink: type, rules and frames. */
  ink: '#16182F',
  /** Logo navy: the initials blocks for teams without a logo. */
  navy: '#232682',
  /** Logo orange as a fill (the bar under the masthead). */
  orange: '#E56D12',
  /** Darker orange for text on the cream ground: about 4.7:1, so it passes AA. */
  orangeText: '#B0500A',
  /** Text on a navy or ink fill. */
  cream: '#F4F1EA',
  /** Rules and dividers between rows. */
  hairline: 'rgba(22, 24, 47, 0.22)',
  /** Secondary text. */
  muted: 'rgba(22, 24, 47, 0.68)',
  rise: '#15803D',
  fall: '#B91C1C',
} as const;

/**
 * Self-hosted families, declared in src/styles/fonts.css and embedded into the
 * PNG by the export hook (embedFonts.ts). Quoted names match the @font-face
 * declarations. Archivo Condensed is the paper look's poster face; it has one
 * weight (900), so headings and team names use it as is.
 */
export const recapFonts = {
  display: "'Archivo Condensed', 'Bebas Neue', Impact, sans-serif",
  heading: "'Archivo Condensed', 'Bebas Neue', Impact, sans-serif",
  body: "'Inter', system-ui, sans-serif",
  numeric: "'IBM Plex Mono', ui-monospace, monospace",
} as const;

export const recapSpacing = {
  gutter: 72,
  blockGap: 40,
} as const;
