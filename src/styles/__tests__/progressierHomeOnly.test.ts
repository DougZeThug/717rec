import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

// jsdom does no styling, so this pins the rule text. Doug's decision
// (2026-12-14): the Progressier install button shows on the Home page only.
describe('base.css install button', () => {
  const baseCss = readFileSync(resolve(__dirname, '../base.css'), 'utf8');

  it('hides the install button on every page but Home', () => {
    expect(baseCss).toContain(
      'body:not(:has([data-page="home"])) .progressier-widget {\n  display: none !important;\n}'
    );
  });

  it('keeps the rules that lift it over the tab bar and hide it over the submit bar', () => {
    expect(baseCss).toContain('.progressier-widget .progressier-widget-icon {\n  bottom:');
    expect(baseCss).toContain(
      'body:has([data-sticky-submit-bar]) .progressier-widget .progressier-widget-icon'
    );
  });
});
