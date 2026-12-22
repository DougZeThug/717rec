import { afterEach, describe, expect, it, vi } from 'vitest';

import { teamInitials } from '../teamInitials';

describe('teamInitials', () => {
  it.each([
    ['Rail Riders', 'RR'],
    ['Bag Bandits', 'BB'],
    ['Wrong Hole', 'WH'],
    ["Baggin' & Braggin'", 'BB'],
    ['Sha-Bags', 'SB'],
    ["Cuzzo's Clinic", 'CC'],
    ['717 Crew', '7C'],
    ['Offdogs', 'OF'],
    ['Corn Stars', 'CS'],
    // "The" is part of the name: it is not skipped.
    ['The Tomato Saucers', 'TT'],
    ['Burning Holes & Taking Souls', 'BH'],
    ['Under_Score/Slash', 'US'],
    // Extra spaces anywhere.
    ['  Rail    Riders  ', 'RR'],
    // One letter.
    ['X', 'X'],
    ['x', 'X'],
    // A symbol-only word is skipped, not counted.
    ['& Co', 'CO'],
    // Empty.
    ['', '?'],
    ['   ', '?'],
  ])('%j reads %j', (name, expected) => {
    expect(teamInitials(name)).toBe(expected);
  });

  // No letter or digit: the first whole emoji, never half of one.
  it.each([
    ['🔥🔥', '🔥'],
    ['🌽 🌽', '🌽'],
    ['👨‍👩‍👧 Crew of none', 'CO'],
    ['👨‍👩‍👧', '👨‍👩‍👧'],
  ])('%j reads %j', (name, expected) => {
    expect(teamInitials(name)).toBe(expected);
  });

  it('never splits a character outside the basic plane', () => {
    // A letter made of two UTF-16 units.
    expect(teamInitials('𝔄𝔅')).toBe('𝔄𝔅');
    expect(teamInitials('𝔄 Team')).toBe('𝔄T');
  });

  describe('on a browser without Intl.Segmenter', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('still reads names with letters, and draws the first whole symbol of an emoji name', () => {
      vi.stubGlobal('Intl', {});
      expect('Segmenter' in Intl).toBe(false);

      expect(teamInitials('Rail Riders')).toBe('RR');
      expect(teamInitials('🔥🔥')).toBe('🔥');
      // No grapheme support: a joined emoji shows its first person, never half of one.
      expect(teamInitials('👨‍👩‍👧')).toBe('👨');
    });
  });
});
