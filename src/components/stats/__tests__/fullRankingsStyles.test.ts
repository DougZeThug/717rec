import { describe, expect, it } from 'vitest';

import {
  STANDINGS_CONTENT_CLASSES,
  STANDINGS_HEADER_CLASSES,
  STANDINGS_TITLE_CLASSES,
  standingsCardClasses,
} from '../fullRankingsStyles';

const light = { isLight: true };
const dark = { isLight: false };

// These were nested ternaries inside the card's cn() calls before they moved here.
describe('standings card theme classes', () => {
  it('gives the card a plain border in light and dark', () => {
    expect(standingsCardClasses(dark)[0]).toBe('border-border');
    expect(standingsCardClasses(light)[0]).toBe('border-border');
  });

  it('adds the warm gradient only to the light theme', () => {
    expect(standingsCardClasses(light)[1]).not.toBe('');
    expect(standingsCardClasses(dark)[1]).toBe('');
  });

  it('gives the header a plain muted band', () => {
    // Flyer look: no blue line and no blue/orange wash in light or dark.
    expect(STANDINGS_HEADER_CLASSES).toBe('paper-panel-head bg-muted/40 border-b border-border');
  });

  it('uses solid foreground text for the title', () => {
    expect(STANDINGS_TITLE_CLASSES).toBe('paper-title text-foreground');
  });

  // The paper-* hooks do nothing until the Standings page turns on the paper ground.
  it('marks the card for the paper look in light and dark', () => {
    [light, dark].forEach((t) => expect(standingsCardClasses(t)).toContain('paper-panel'));
  });

  it('washes the content from tokens', () => {
    // Light and dark share one wash. `--muted` and `--card` are set by each
    // theme, so the same two classes are right in both and need no `dark:` twin.
    expect(STANDINGS_CONTENT_CLASSES).toBe('paper-flat bg-gradient-to-br from-muted to-card');
  });
});
