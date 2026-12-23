import { describe, expect, it } from 'vitest';

import { formatBracketName } from '../formatBracketName';

describe('formatBracketName', () => {
  it.each([
    ['Fall2026', 'Fall 2026'],
    ['Rec Winter2026 Playoffs', 'Rec Winter 2026 Playoffs'],
    ['Fall 2026', 'Fall 2026'],
    ['Division A2', 'Division A2'],
    ['Code12345', 'Code12345'],
    ['', ''],
  ])('reads %s as %s', (stored, shown) => {
    expect(formatBracketName(stored)).toBe(shown);
  });
});
