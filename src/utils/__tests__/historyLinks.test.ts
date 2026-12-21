import { describe, expect, it } from 'vitest';

import { historySeasonHref, seasonAnchorId, seasonIdFromHash } from '../historyLinks';

describe('historyLinks', () => {
  it('builds a season link and reads the season back from its hash', () => {
    expect(seasonAnchorId('abc-123')).toBe('season-abc-123');
    expect(historySeasonHref('abc-123')).toBe('/history#season-abc-123');
    expect(seasonIdFromHash('#season-abc-123')).toBe('abc-123');
  });

  it('reads no season from another hash, an empty one or a broken escape', () => {
    expect(seasonIdFromHash('')).toBeNull();
    expect(seasonIdFromHash('#match-1')).toBeNull();
    expect(seasonIdFromHash('#season-')).toBeNull();
    expect(seasonIdFromHash('#season-%E0')).toBeNull();
  });
});
