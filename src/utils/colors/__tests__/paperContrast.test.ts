import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { getSosColor, getSweepRateColor } from '../index';
import { getPowerScoreColor } from '../powerScoreColors';
import { getStandingsPercentageColor } from '../standingsColors';
import { getWinPercentageColor } from '../winPercentageColors';

// Performance colours are text on the paper. jsdom does no styling, so this
// works the contrast out from Tailwind's own OKLCH values and the paper
// colours, the same maths a browser uses (WCAG 2 relative luminance).

const twTheme = readFileSync(
  createRequire(import.meta.url).resolve('tailwindcss/theme.css'),
  'utf8'
);
const paperCss = readFileSync(resolve(__dirname, '../../../styles/paper.css'), 'utf8');
const indexCss = readFileSync(resolve(__dirname, '../../../index.css'), 'utf8');

/** OKLCH -> linear sRGB (clipped to the sRGB gamut, as the screen shows it). */
const oklchToLinear = (l: number, c: number, h: number): number[] => {
  const labA = c * Math.cos((h * Math.PI) / 180);
  const labB = c * Math.sin((h * Math.PI) / 180);
  const lms = [
    (l + 0.3963377774 * labA + 0.2158037573 * labB) ** 3,
    (l - 0.1055613458 * labA - 0.0638541728 * labB) ** 3,
    (l - 0.0894841775 * labA - 1.291485548 * labB) ** 3,
  ];
  return [
    4.0767416621 * lms[0] - 3.3077115913 * lms[1] + 0.2309699292 * lms[2],
    -1.2684380046 * lms[0] + 2.6097574011 * lms[1] - 0.3413193965 * lms[2],
    -0.0041960863 * lms[0] - 0.7034186147 * lms[1] + 1.707614701 * lms[2],
  ].map((v) => Math.min(1, Math.max(0, v)));
};

const hexToLinear = (hex: string): number[] =>
  [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

const luminance = ([red, green, blue]: number[]): number =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;

const contrast = (a: number[], b: number[]): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Linear RGB of a Tailwind colour such as `green-800`. */
const twColor = (name: string): number[] => {
  const match = new RegExp(
    `--color-${name}:\\s*oklch\\(([\\d.]+)% ([\\d.]+) ([\\d.]+)\\)`,
    'u'
  ).exec(twTheme);
  if (!match) throw new Error(`No Tailwind colour ${name}`);
  return oklchToLinear(Number(match[1]) / 100, Number(match[2]), Number(match[3]));
};

// The page paper and the paper card, in each theme.
const PAPER = {
  light: { ground: '#efe7d6', card: '#f4f1ea' },
  dark: { ground: '#16182a', card: '#1b1e38' },
};

/** The light and the dark text colour of a class list such as `text-red-700 dark:text-red-400`. */
const shades = (classes: string) => ({
  light: /(?:^|\s)text-([a-z]+-\d{3})(?:\s|$)/.exec(classes)?.[1],
  dark: /(?:^|\s)dark:text-([a-z]+-\d{3})(?:\s|$)/.exec(classes)?.[1],
});

// One input per band of each map.
const MAPS: Array<[string, (v: number) => string, number[]]> = [
  ['getPowerScoreColor', getPowerScoreColor, [90, 75, 65, 55, 45, 35, 25, 10]],
  ['getSosColor', getSosColor, [0.9, 0.8, 0.6, 0.4]],
  ['getSweepRateColor', getSweepRateColor, [80, 60, 45, 30, 10]],
  ['getWinPercentageColor', getWinPercentageColor, [0.9, 0.6, 0.45, 0.2]],
  ['getStandingsPercentageColor', getStandingsPercentageColor, [80, 65, 50, 20]],
];

const cases = MAPS.flatMap(([name, fn, inputs]) =>
  inputs.map((input) => ({ name, input, classes: fn(input) }))
);

describe('performance colours on the paper', () => {
  it('still match the paper colours in the CSS', () => {
    expect(paperCss).toContain(`background-color: ${PAPER.light.ground};`);
    expect(paperCss).toContain(`background-color: ${PAPER.dark.ground};`);
    expect(paperCss).toContain(`background-color: ${PAPER.dark.card};`);
    expect(indexCss).toContain(`--color-paper-cream: ${PAPER.light.card};`);
  });

  it.each(cases)('$name($input) reads at 4.5:1 or more in both themes', ({ classes }) => {
    const { light, dark } = shades(classes);
    expect(light).toBeDefined();
    expect(dark).toBeDefined();
    for (const surface of Object.values(PAPER.light)) {
      expect(contrast(twColor(light ?? ''), hexToLinear(surface))).toBeGreaterThanOrEqual(4.5);
    }
    for (const surface of Object.values(PAPER.dark)) {
      expect(contrast(twColor(dark ?? ''), hexToLinear(surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps each map in its own order of hues (no two bands share a colour)', () => {
    for (const [, fn, inputs] of MAPS) {
      const all = inputs.map((input) => fn(input));
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('measures the old light shades as failing, so the check has teeth', () => {
    expect(contrast(twColor('blue-600'), hexToLinear(PAPER.light.ground))).toBeLessThan(4.5);
    expect(contrast(twColor('yellow-700'), hexToLinear(PAPER.light.ground))).toBeLessThan(4.5);
    expect(contrast(twColor('red-500'), hexToLinear(PAPER.dark.card))).toBeLessThan(4.5);
  });
});
