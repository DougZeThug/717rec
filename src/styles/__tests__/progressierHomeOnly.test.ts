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

  it('gives the Home footer room so the button never covers its last links', () => {
    expect(baseCss).toContain(
      'body:has([data-page="home"]) footer.paper-footer {\n  padding-bottom: calc(var(--bottom-nav-h) + 12px + 52px + 1rem);\n}'
    );
  });

  it('steps aside for dialogs, sheets, form notices, the phone menu and the keyboard', () => {
    for (const selector of [
      "body:has([role='dialog'][data-state='open']) .progressier-widget",
      "body:has([role='alertdialog'][data-state='open']) .progressier-widget",
      'body:has([data-install-hold]) .progressier-widget',
      'body:has(#mobile-navigation-panel) .progressier-widget',
      "textarea, select, [contenteditable='true']):focus) .progressier-widget",
    ]) {
      expect(baseCss).toContain(selector);
    }
  });

  it('shows the button on Home only once the footer end is on screen', () => {
    expect(baseCss).toContain(
      'body:has([data-page="home"]):not([data-install-clear]) .progressier-widget {\n  display: none !important;\n}'
    );
  });

  it('keeps the button above the phone safe area', () => {
    expect(baseCss).toContain('env(safe-area-inset-bottom, 0px)) + 12px) !important;');
  });

  it('leaves the install banner to the Progressier dashboard', () => {
    expect(baseCss).not.toContain('.progressier-install-banner');
  });
});

describe('paper.css phone menu install row', () => {
  const paperCss = readFileSync(resolve(__dirname, '../paper.css'), 'utf8');

  // The button is empty until Progressier fills it, so a failed load must not
  // leave a blank row in the menu.
  it('hides the install row until Progressier marks it initialized', () => {
    expect(paperCss).toContain(
      '.paper-menu-panel .progressier-install-button:not(.initialized) {\n  display: none;\n}'
    );
  });

  it('left-aligns the text Progressier writes', () => {
    expect(paperCss).toContain('justify-content: flex-start !important;');
  });
});
