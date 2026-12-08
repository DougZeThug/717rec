import { describe, expect, it } from 'vitest';

import { gradients } from '@/styles/design-system';

import {
  careerCardClasses,
  careerContentClasses,
  careerExportButtonClasses,
  careerHeaderClasses,
  careerHeaderPadding,
  careerTitleClasses,
} from '../careerCardStyles';

const winter = { isWinterTheme: true, isLight: false };
const light = { isWinterTheme: false, isLight: true };
const dark = { isWinterTheme: false, isLight: false };

// Three themes, and winter wins wherever they overlap. These were nested
// ternaries inside the two career cards' cn() calls before they moved here —
// which is where the complexity warning on the rankings card came from.
describe('career card theme classes', () => {
  it('gives the card a frost border in winter and a plain one otherwise', () => {
    expect(careerCardClasses(winter)[0]).toContain('border-frost-border');
    expect(careerCardClasses(dark)[0]).toBe('border-border');
    expect(careerCardClasses(light)[0]).toBe('border-border');
  });

  it('adds the solid light-card surface only to the light theme', () => {
    const lightSurface = careerCardClasses(light)[1];
    expect(lightSurface).toBe(gradients.card.blueOrange);
    expect(lightSurface).toContain('bg-none');
    expect(lightSurface).not.toContain('gradient');
    expect(careerCardClasses(dark)[1]).toBe('');
    expect(careerCardClasses(winter)[1]).toBe('');
  });

  it('gives the header a flat muted tint outside winter and the card surface in winter', () => {
    const [w, l, d] = [winter, light, dark].map((t) => careerHeaderClasses(t)[0]);
    expect(w).toContain('hsl(var(--card))');
    expect(l).toBe('bg-muted/40');
    expect(d).toBe('bg-muted/40');
    expect(l).not.toContain('gradient');
  });

  it('borders the header with frost in winter and a plain line otherwise', () => {
    expect(careerHeaderClasses(winter)[1]).toContain('border-frost-border');
    expect(careerHeaderClasses(dark)[1]).toBe('border-b border-border');
  });

  it('sits the body on the card surface in winter and a gradient otherwise', () => {
    expect(careerContentClasses(winter)).toContain('hsl(var(--card))');
    expect(careerContentClasses(dark)).toContain('from-muted');
  });

  it('matches the Export button border to the card', () => {
    expect(careerExportButtonClasses(winter)).toContain('border-frost-border');
    expect(careerExportButtonClasses(dark)).toContain('border-muted-foreground');
  });
});

describe('career card sizing', () => {
  it('tightens the header padding on a phone', () => {
    expect(careerHeaderPadding(true)).not.toBe(careerHeaderPadding(false));
    expect(careerHeaderPadding(true)).toContain('py-2.5');
  });

  it('shrinks the title on a phone but keeps its solid colour in both', () => {
    const [phone, desktop] = [careerTitleClasses(true), careerTitleClasses(false)];
    expect(phone).toContain('text-lg');
    expect(desktop).toContain('text-xl sm:text-2xl');
    // The colour is not a size choice, so it is on both. No gradient text.
    expect(phone).toContain('text-foreground');
    expect(desktop).toContain('text-foreground');
    expect(phone.join(' ')).not.toContain('bg-clip-text');
    expect(desktop.join(' ')).not.toContain('bg-clip-text');
  });
});
