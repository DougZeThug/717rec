import { describe, expect, it } from 'vitest';

import { splitSentences } from '../sentences';

describe('splitSentences', () => {
  it.each([
    [['Eight titles.', 'This one took two finals.']],
    [['They both swept us.', 'We beat both for the title.']],
    [['Our first win?', 'We swept the champs.']],
    [['3–9 in Fall 2026.']],
    // A name with a point in it stays whole.
    [['First time against Toss D.Bag.']],
    [['First time against St. Louis T. Baggers.', 'It was close.']],
    [['No point at the end']],
  ])('%j', (sentences) => {
    expect(splitSentences(sentences.join(' '))).toEqual(sentences);
  });
});
