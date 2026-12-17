import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * index.html preloads the paper stock texture before React draws the page, so
 * the page box (Lighthouse's largest paint) is not left waiting for it. The
 * preload is only useful while it names the same file that paper.css paints
 * for the same theme, and reads the theme where next-themes keeps it.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

const INDEX = read('index.html');
const PAPER_CSS = read('src/styles/paper.css');
const MAIN = read('src/main.tsx');

/** The background-image url of the first rule with exactly this selector. */
const imageFor = (selector: string): string | undefined => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rule = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(PAPER_CSS);
  return rule ? /background-image:\s*url\('([^']+)'\)/.exec(rule[1])?.[1] : undefined;
};

describe('paper texture preload in index.html', () => {
  const preload = /link\.href = dark \? '([^']+)' : '([^']+)';/.exec(INDEX);

  it('picks a stock texture by theme', () => {
    expect(preload).not.toBeNull();
  });

  it('preloads the same dark stock that paper.css paints', () => {
    expect(preload?.[1]).toBe(imageFor('.dark .paper-ground'));
  });

  it('preloads the same light stock that paper.css paints', () => {
    expect(preload?.[2]).toBe(imageFor('.paper-ground'));
  });

  it('names files that exist in public/', () => {
    for (const url of [preload?.[1], preload?.[2]]) {
      expect(url && existsSync(path.join(ROOT, 'public', url))).toBe(true);
    }
  });

  it('reads the theme where next-themes keeps it, dark unless light was chosen', () => {
    // next-themes stores the choice under "theme" unless storageKey is set.
    expect(MAIN).not.toMatch(/storageKey/);
    expect(MAIN).toMatch(/defaultTheme="dark"/);
    expect(MAIN).toMatch(/enableSystem=\{false\}/);
    expect(INDEX).toContain("localStorage.getItem('theme') !== 'light'");
  });
});
