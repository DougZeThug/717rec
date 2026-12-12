import { describe, expect, it } from 'vitest';

import { countReactions } from '../countReactions';

const row = (emoji: string, user_id: string) => ({ emoji, user_id });

describe('countReactions', () => {
  it('groups rows by emoji, most-used first, and lists who reacted', () => {
    const counts = countReactions([
      row('👍', 'u1'),
      row('🔥', 'u2'),
      row('🔥', 'u3'),
      row('👍', 'u4'),
      row('🔥', 'u1'),
    ]);

    expect(counts).toEqual([
      { emoji: '🔥', count: 3, users: ['u2', 'u3', 'u1'], hasReacted: false },
      { emoji: '👍', count: 2, users: ['u1', 'u4'], hasReacted: false },
    ]);
  });

  it('marks an emoji the current user used, wherever their row sits', () => {
    const counts = countReactions([row('👍', 'u2'), row('👍', 'me'), row('🎯', 'u3')], 'me');

    expect(counts.find((c) => c.emoji === '👍')?.hasReacted).toBe(true);
    expect(counts.find((c) => c.emoji === '🎯')?.hasReacted).toBe(false);
  });

  it('marks nothing when nobody is signed in', () => {
    expect(countReactions([row('👍', 'u1')]).every((c) => !c.hasReacted)).toBe(true);
  });

  it('gives an empty list for no reactions', () => {
    expect(countReactions([], 'me')).toEqual([]);
  });
});
