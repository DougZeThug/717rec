import { describe, expect, it } from 'vitest';

import { gradients } from '@/styles/design-system';

import {
  CAREER_CONTENT_CLASSES,
  CAREER_EXPORT_BUTTON_CLASSES,
  CAREER_HEADER_CLASSES,
  careerCardClasses,
  careerHeaderPadding,
  careerTitleClasses,
} from '../careerCardStyles';

const light = { isLight: true };
const dark = { isLight: false };

// These were nested ternaries inside the two career cards' cn() calls before
// they moved here — which is where the complexity warning on the rankings card
// came from.
describe('career card theme classes', () => {
  it('gives the card a plain border in light and dark', () => {
    expect(careerCardClasses(dark)[0]).toBe('border-border');
    expect(careerCardClasses(light)[0]).toBe('border-border');
  });

  it('adds the solid light-card surface only to the light theme', () => {
    const lightSurface = careerCardClasses(light)[1];
    expect(lightSurface).toBe(gradients.card.blueOrange);
    expect(lightSurface).toContain('bg-none');
    expect(lightSurface).not.toContain('gradient');
    expect(careerCardClasses(dark)[1]).toBe('');
  });

  it('gives the header a flat muted tint and a plain line', () => {
    expect(CAREER_HEADER_CLASSES[0]).toBe('bg-muted/40');
    expect(CAREER_HEADER_CLASSES[1]).toBe('border-b border-border');
    expect(CAREER_HEADER_CLASSES.join(' ')).not.toContain('gradient');
  });

  it('sits the body on a gradient', () => {
    expect(CAREER_CONTENT_CLASSES).toContain('from-muted');
  });

  it('matches the Export button border to the card', () => {
    expect(CAREER_EXPORT_BUTTON_CLASSES).toContain('border-muted-foreground');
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
