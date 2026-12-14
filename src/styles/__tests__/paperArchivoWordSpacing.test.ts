import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const paperCss = readFileSync(resolve(__dirname, '..', 'paper.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
);

/** Every innermost `selector { declarations }` rule (rules inside @media match too). */
const rules = [...paperCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
  selector: match[1].trim(),
  body: match[2],
}));

describe('paper.css Archivo word spacing', () => {
  // Archivo Black is condensed and closes the gap between words, so
  // "WELCOME TO 717REC" read as "WELCOME TO717REC". Every rule that sets the
  // font must also open the word gap.
  const archivoRules = rules.filter((rule) => rule.body.includes('var(--font-archivo)'));

  it('finds the Archivo rules', () => {
    expect(archivoRules.length).toBeGreaterThan(10);
  });

  it.each(archivoRules.map((rule) => [rule.selector, rule.body]))(
    '%s sets word-spacing',
    (_selector, body) => {
      expect(body).toMatch(/word-spacing:\s*0\.08em;/);
    }
  );
});
