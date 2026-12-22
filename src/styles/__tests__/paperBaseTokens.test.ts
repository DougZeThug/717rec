import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const css = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');

/** The text between `selector {` and its closing brace (the blocks here do not nest). */
const block = (text: string, selector: string): string => {
  const start = text.indexOf(`${selector} {`);
  if (start === -1) return '';
  return text.slice(start, text.indexOf('}', start));
};

const token = (text: string, name: string): string | undefined =>
  new RegExp(`${name}:\\s*([^;]+);`).exec(text)?.[1]?.trim();

type Rgb = [number, number, number];

/** An `H S% L%` triplet (as theme.css writes it) to 0-255 sRGB. */
const hslToRgb = (triplet: string): Rgb => {
  const [hue, saturation, lightness] = triplet.split(/\s+/).map((part) => Number.parseFloat(part));
  const sat = saturation / 100;
  const light = lightness / 100;
  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const sector = (((hue % 360) + 360) % 360) / 60;
  const secondary = chroma * (1 - Math.abs((sector % 2) - 1));
  const sectors: Rgb[] = [
    [chroma, secondary, 0],
    [secondary, chroma, 0],
    [0, chroma, secondary],
    [0, secondary, chroma],
    [secondary, 0, chroma],
    [chroma, 0, secondary],
  ];
  const [red, green, blue] = sectors[Math.min(Math.floor(sector), 5)];
  const offset = light - chroma / 2;
  return [red + offset, green + offset, blue + offset].map((value) =>
    Math.round(value * 255)
  ) as Rgb;
};

const hex = (rgb: Rgb) => `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;

/** A colour at `alpha` laid over `base`, as the browser paints `bg-x/10`. */
const tint = (fill: Rgb, alpha: number, base: Rgb): Rgb =>
  fill.map((value, index) => Math.round(value * alpha + base[index] * (1 - alpha))) as Rgb;

const luminance = (rgb: Rgb) => {
  const [red, green, blue] = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

/** WCAG contrast ratio. */
const contrast = (one: Rgb, other: Rgb) => {
  const [higher, lower] = [luminance(one), luminance(other)].sort(
    (first, second) => second - first
  );
  return (higher + 0.05) / (lower + 0.05);
};

/** A `#rrggbb` colour to 0-255 sRGB. */
const fromHex = (value: string): Rgb =>
  [1, 3, 5].map((start) => Number.parseInt(value.slice(start, start + 2), 16)) as Rgb;

const theme = css('theme.css');
const modes = { light: block(theme, ':root'), dark: block(theme, '.dark') };

const color = (mode: keyof typeof modes, name: string): Rgb => {
  const value = token(modes[mode], name);
  if (!value) throw new Error(`${name} is missing in ${mode}`);
  return hslToRgb(value);
};

describe('paper corners are the base radius', () => {
  it('is square, written as 0px so calc(var(--radius-input) - 4px) stays valid', () => {
    expect(token(modes.light, '--radius')).toBe('0px');
    expect(token(modes.light, '--radius-card')).toBe('0px');
    expect(token(modes.light, '--radius-input')).toBe('0px');
    expect(token(modes.dark, '--radius')).toBeUndefined();
  });

  // These radii are 0px in every theme, so a paper.css rule that squares them
  // again does nothing. Only fixed radii (rounded, rounded-xl and the like)
  // need a rule.
  it('leaves the token radii out of the paper.css square-corner rules', () => {
    expect(css('paper.css')).not.toMatch(/\.rounded-(sm|md|lg|card|input|t-lg)\b/);
  });
});

describe('paper colours are the base theme tokens', () => {
  // jsdom does no styling, so this reads the CSS text. The base tokens are the
  // colours paper.css paints, so the phone tab bar, skeletons and pop-ups that
  // paper.css does not reach match the paper pages.
  it('uses the paper ground, cream card and ink', () => {
    expect(hex(color('light', '--background'))).toBe('#efe7d6');
    expect(hex(color('light', '--card'))).toBe('#f4f1ea');
    expect(hex(color('light', '--popover'))).toBe('#f4f1ea');
    expect(hex(color('light', '--foreground'))).toBe('#16182f');
    expect(hex(color('dark', '--background'))).toBe('#16182a');
    expect(hex(color('dark', '--card'))).toBe('#1b1e38');
    expect(hex(color('dark', '--popover'))).toBe('#1b1e38');
    expect(hex(color('dark', '--foreground'))).toBe('#f4f1ea');
  });

  describe.each(['light', 'dark'] as const)('%s', (mode) => {
    const surfaces = ['--background', '--card', '--muted'] as const;
    const tokenColor = (name: string) => color(mode, name);

    it.each(surfaces)('text and muted text read at 4.5:1 or better on %s', (surface) => {
      expect(contrast(tokenColor('--foreground'), tokenColor(surface))).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokenColor('--muted-foreground'), tokenColor(surface))
      ).toBeGreaterThanOrEqual(4.5);
    });

    it.each(['--background', '--card'])('field outlines reach 3:1 on %s', (surface) => {
      expect(contrast(tokenColor('--input'), tokenColor(surface))).toBeGreaterThanOrEqual(3);
    });

    it.each(['--background', '--card'])('tinted text reads at 4.5:1 over %s', (surface) => {
      const base = tokenColor(surface);
      for (const alpha of [0.1, 0.2]) {
        expect(
          contrast(tokenColor('--primary-text'), tint(tokenColor('--primary'), alpha, base))
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(
        contrast(tokenColor('--destructive-text'), tint(tokenColor('--destructive'), 0.1, base))
      ).toBeGreaterThanOrEqual(4.5);
      // Division badges: a 15% tint, 25% on hover.
      for (const division of ['competitive', 'intermediate', 'recreational']) {
        for (const alpha of [0.15, 0.25]) {
          expect(
            contrast(
              tokenColor(`--${division}-soft-text`),
              tint(tokenColor(`--${division}-soft`), alpha, base)
            )
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  });
});

// Win and loss marks (scores, records, rank arrows) use text-success and
// text-destructive-text instead of raw green and red.
describe('win and loss text on the paper', () => {
  describe.each(['light', 'dark'] as const)('%s', (mode) => {
    it.each(['--background', '--card'])(
      'green and red read at 4.5:1 or better on %s',
      (surface) => {
        for (const text of ['--success', '--destructive-text']) {
          expect(contrast(color(mode, text), color(mode, surface))).toBeGreaterThanOrEqual(4.5);
        }
      }
    );

    it('red reads at 4.5:1 or better on --muted', () => {
      expect(
        contrast(color(mode, '--destructive-text'), color(mode, '--muted'))
      ).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('dark green reads at 4.5:1 or better on --muted', () => {
    expect(contrast(color('dark', '--success'), color('dark', '--muted'))).toBeGreaterThanOrEqual(
      4.5
    );
  });

  // Light green on --muted is 4.3:1: enough for large text (3:1), not for
  // small text. Two places put it there. The match card score pill (24px black
  // type on bg-muted/80) is large text. The small rank-change mark
  // (RankTrendIndicator, 12px) sits on the muted ranking rows (RankingTableRow:
  // bg-muted/50 even rows, bg-muted when expanded), so it can be under 4.5:1.
  // Its up or down trend arrow and its + or - sign carry the meaning without
  // colour.
  it('light green on --muted still reaches 3:1 for large text', () => {
    expect(contrast(color('light', '--success'), color('light', '--muted'))).toBeGreaterThanOrEqual(
      3
    );
  });
});

describe('paper field edges (--input)', () => {
  // One field edge on every page: ink in light mode, and in
  // dark mode the cream edge the plain pages used (cream at 60% on the dark
  // ground), as a solid colour.
  it('is ink in light mode and the cream edge in dark mode', () => {
    expect(hex(color('light', '--input'))).toBe('#16182f');
    expect(hex(color('dark', '--input'))).toBe('#9b9a9d');
    expect(hex(tint(fromHex('#f4f1ea'), 0.6, color('dark', '--background')))).toBe('#9b9a9d');
  });

  // The token does it now; a paper.css rule for border-input would paint twice.
  it('has no paper.css rule for border-input', () => {
    expect(css('paper.css')).not.toContain('.border-input');
  });
});

describe('paper red danger confirms (paperDanger in button-variants.ts)', () => {
  const ink = fromHex(token(css('../index.css'), '--color-paper-ink') ?? '');
  // At rest the red fill; on hover the caller's bg-destructive/90 over the ground or the dialog card.
  const reds = (mode: keyof typeof modes): Rgb[] => [
    color(mode, '--destructive'),
    ...(['--background', '--card'] as const).map((surface) =>
      tint(color(mode, '--destructive'), 0.9, color(mode, surface))
    ),
  ];

  it('ink type reads at 4.5:1 or better on the light red', () => {
    expect(hex(ink)).toBe('#16182f');
    for (const red of reds('light')) {
      expect(contrast(ink, red)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('white type reads at 4.5:1 or better on the dark red', () => {
    for (const red of reds('dark')) {
      expect(contrast(color('dark', '--destructive-foreground'), red)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

// The red toast (the destructive variant in src/components/ui/toast.tsx) uses
// the same rule: ink type on the light red, white on the dark red. Its
// description is full ink in light mode and 90% white in dark mode.
describe('red toasts (destructive variant in toast.tsx)', () => {
  const ink = fromHex(token(css('../index.css'), '--color-paper-ink') ?? '');

  it('title and description read at 4.5:1 or better in light mode', () => {
    expect(contrast(ink, color('light', '--destructive'))).toBeGreaterThanOrEqual(4.5);
  });

  it('title and 90% description read at 4.5:1 or better in dark mode', () => {
    const red = color('dark', '--destructive');
    const white = color('dark', '--destructive-foreground');
    expect(contrast(white, red)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tint(white, 0.9, red), red)).toBeGreaterThanOrEqual(4.5);
  });
});
