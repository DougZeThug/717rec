import { describe, expect, it } from 'vitest';

import { cardAnimations } from '../cards';

describe('card design presets', () => {
  // Stat tiles had pastel gradient presets in light mode. They are gone: the
  // tiles draw on the plain card colour in every theme.
  it('has no gradient presets', async () => {
    const cardsModule = await import('../cards');
    expect(Object.keys(cardsModule)).toEqual(['cardAnimations']);
  });

  // Stat tiles used to stagger in; only the hover and press presets are left.
  it('keeps only the hover and press presets', () => {
    expect(Object.keys(cardAnimations)).toEqual(['hover', 'tap']);
  });
});
