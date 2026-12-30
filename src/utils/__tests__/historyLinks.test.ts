import { describe, expect, it } from 'vitest';

import {
  historySeasonHref,
  linkedPartFromHash,
  nightFromSearch,
  RECORD_BOOK_HREF,
  RIVALRIES_HREF,
  seasonAnchorId,
  seasonIdFromHash,
} from '../historyLinks';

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

  it('names the part an address points at: a season, the Record Book, or none', () => {
    expect(linkedPartFromHash(new URL(RECORD_BOOK_HREF, 'https://league.test').hash)).toBe(
      'record-book'
    );
    expect(linkedPartFromHash(new URL(RIVALRIES_HREF, 'https://league.test').hash)).toBe(
      'rivalries'
    );
    expect(linkedPartFromHash('#season-abc-123')).toBe('season-abc-123');
    expect(linkedPartFromHash('')).toBeNull();
    expect(linkedPartFromHash('#season-')).toBeNull();
    expect(linkedPartFromHash('#match-1')).toBeNull();
  });

  it('takes one league night along and reads it back', () => {
    const href = historySeasonHref('abc-123', '2026-10-15');
    expect(href).toBe('/history?night=2026-10-15#season-abc-123');
    expect(nightFromSearch(new URL(href, 'https://league.test').search)).toBe('2026-10-15');
  });

  it.each(['', '?night=', '?night=soon', '?night=2026-02-31', '?night=2026-13-01', '?day=1'])(
    'reads no night from "%s"',
    (search) => {
      expect(nightFromSearch(search)).toBeNull();
    }
  );
});
