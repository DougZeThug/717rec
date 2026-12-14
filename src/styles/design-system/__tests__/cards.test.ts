import { describe, expect, it } from 'vitest';

import { cardAnimations } from '../cards';

describe('card design presets', () => {
  // Stat tiles had pastel gradient presets in light mode. They are gone: the
  // tiles draw on the plain card colour in every theme.
  it('has no gradient presets', async () => {
    const cardsModule = await import('../cards');
    expect(Object.keys(cardsModule)).toEqual(['cardAnimations']);
  });

  it('staggers each card in by a tenth of a second', () => {
    const visible = cardAnimations.stagger.visible;

    expect(visible(0).transition.delay).toBe(0);
    expect(visible(3).transition.delay).toBeCloseTo(0.3);
    expect(visible(3)).toMatchObject({
      opacity: 1,
      y: 0,
      transition: { duration: 0.4, ease: 'easeOut' },
    });
  });
});
