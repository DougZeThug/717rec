import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const paperCss = readFileSync(resolve(__dirname, '..', 'paper.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
);

describe('paper.css section heads', () => {
  // The orange "01", "02"... before each homepage section title are gone.
  it('prints no section numbers', () => {
    expect(paperCss).not.toMatch(/counter-(reset|increment):\s*paper-section/);
    expect(paperCss).not.toMatch(/counter\(paper-section/);
  });

  it('keeps the 3px ink rule on top of a section', () => {
    expect(paperCss).toMatch(/\.paper-ground \.paper-section \{\s*border-top-width: 3px;\s*\}/);
  });
});
