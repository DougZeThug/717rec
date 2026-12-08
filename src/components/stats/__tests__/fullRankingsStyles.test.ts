import { describe, expect, it } from 'vitest';

import {
  standingsCardClasses,
  standingsContentClasses,
  standingsDescriptionClasses,
  standingsHeaderClasses,
  standingsTitleClasses,
} from '../fullRankingsStyles';

const winter = { isWinterTheme: true, isLight: false };
const light = { isWinterTheme: false, isLight: true };
const dark = { isWinterTheme: false, isLight: false };

// Three themes, and the winter one wins wherever they overlap. These were
// nested ternaries inside the card's cn() calls before they moved here.
describe('standings card theme classes', () => {
  it('gives the card a frost border in winter and a plain one otherwise', () => {
    expect(standingsCardClasses(winter)[0]).toContain('winter-card-surface');
    expect(standingsCardClasses(dark)[0]).toBe('border-border');
    expect(standingsCardClasses(light)[0]).toBe('border-border');
  });

  it('adds the warm gradient only to the light theme', () => {
    expect(standingsCardClasses(light)[1]).not.toBe('');
    expect(standingsCardClasses(dark)[1]).toBe('');
    expect(standingsCardClasses(winter)[1]).toBe('');
  });

  it('gives the header a frost tint in winter and a plain muted band otherwise', () => {
    const [w, l, d] = [winter, light, dark].map(standingsHeaderClasses);

    expect(w).toContain('bg-frost-primary/5');
    // Flyer look: no blue line and no blue/orange wash in light or dark.
    expect(l).toBe('bg-muted/40 border-b border-border');
    expect(d).toBe('bg-muted/40 border-b border-border');
  });

  it('uses solid foreground text for the title in every theme', () => {
    expect(standingsTitleClasses(winter)).toContain('text-[hsl(var(--foreground))]');
    expect(standingsTitleClasses(light)).toBe('text-foreground');
    expect(standingsTitleClasses(dark)).toBe('text-foreground');
  });

  it('leaves the description to the card token outside winter', () => {
    // Light and dark both resolve to `--muted-foreground`, which
    // `CardDescription` already applies, so neither needs a class of its own.
    expect(standingsDescriptionClasses(winter)).toContain('muted-foreground');
    expect(standingsDescriptionClasses(light)).toBe('');
    expect(standingsDescriptionClasses(dark)).toBe('');
  });

  it('leaves the content transparent in winter, and washes it from tokens otherwise', () => {
    expect(standingsContentClasses(winter)).toBe('bg-transparent');
    // Light and dark share one wash now. `--muted` and `--card` are set by each
    // theme, so the same two classes are right in both and need no `dark:` twin.
    expect(standingsContentClasses(dark)).toBe('bg-gradient-to-br from-muted to-card');
    expect(standingsContentClasses(light)).toBe(standingsContentClasses(dark));
  });
});
