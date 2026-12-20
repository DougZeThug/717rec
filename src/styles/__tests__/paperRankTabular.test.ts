import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const paperCss = readFileSync(resolve(__dirname, '..', 'paper.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
);

describe('paper.css rank numbers', () => {
  // Ranks stack in a column (standings table, ranking cards, career views) in
  // Archivo, whose digits differ in width. The Archivo file has tabular
  // figures, so "11" and "17" take the same room.
  it('prints .paper-rank with tabular figures', () => {
    const rule = /\.paper-ground \.paper-rank \{([^}]*)\}/.exec(paperCss)?.[1];

    expect(rule).toBeDefined();
    expect(rule).toMatch(/font-variant-numeric:\s*tabular-nums;/);
  });
});
