import { describe, expect, it } from 'vitest';

import * as cards from '../cards';

describe('card design presets', () => {
  // Stat tiles had pastel gradient presets in light mode. They are gone: the
  // tiles draw on the plain card colour in every theme.
  it('has no gradient presets', () => {
    expect(Object.keys(cards)).toEqual(['cardAnimations']);
  });

  it('staggers each card in by a tenth of a second', () => {
    const visible = cards.cardAnimations.stagger.visible;

    expect(visible(0).transition.delay).toBe(0);
    expect(visible(3).transition.delay).toBeCloseTo(0.3);
    expect(visible(3)).toMatchObject({
      opacity: 1,
      y: 0,
      transition: { duration: 0.4, ease: 'easeOut' },
    });
  });
});
