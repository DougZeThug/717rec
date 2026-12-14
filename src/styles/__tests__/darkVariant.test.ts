import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const css = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
const indexCss = readFileSync(resolve(__dirname, '..', '..', 'index.css'), 'utf8');

/**
 * next-themes puts `.dark` on <html>. Every `dark:` utility and the plain-CSS
 * dark rules key off that one class.
 */
describe('dark variant', () => {
  it('matches inside .dark, with the weight of one class', () => {
    const variant = indexCss.match(/@custom-variant dark \(([^;]+)\);/)?.[1];
    expect(variant).toBe('&:is(.dark *)');
  });

  it('keeps the plain-CSS dark rules on .dark', () => {
    expect(css('utilities.css')).toMatch(/\.dark \.cornhole-bg::before\s*\{/);
    expect(css('brackets-viewer-717rec-theme.css')).toMatch(/\.dark \.brackets-viewer\s*\{/);
  });

  it('tells the browser the dark theme is dark', () => {
    expect(css('base.css')).toMatch(/\.dark\s*\{\s*color-scheme:\s*dark/);
  });
});
